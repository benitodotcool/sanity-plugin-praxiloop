import type {Input} from 'mediabunny'

import {encodeAudio, renderAudio} from './audio.ts'
import {addSound, bufferOf, mp4Output} from './mp4.ts'
import type {Mediabunny} from './mp4.ts'
import {cropOf, pictureBudget, posterTimesOf, renditionsOf, resolveSettings, weight} from './settings.ts'
import type {Crop, PraxiSettings, Size, Source} from './settings.ts'

const WEBP_QUALITY = 0.62
const JPEG_QUALITY = 0.8

export interface EncodedVideo {
  /** Seconds. */
  duration: number
  /** Of the widest rendition. */
  width: number
  height: number
  /** MP4s, narrowest first. Silent, unless the sound is embedded. */
  renditions: {width: number; height: number; blob: Blob}[]
  posters: {time: number; blob: Blob}[]
  /** As long as the video. Null when there is no sound, or when it is in the renditions. */
  audio: Blob | null
  hasSound: boolean
  source: {filename: string; width: number; height: number; size: number}
  /** The source is HDR. The renditions are SDR: Chrome keeps the colours it shows for the source, Safari makes them paler. */
  hdr: boolean
}

export interface EncodeOptions {
  /** From 0 to 1. */
  onProgress?: (progress: number) => void
  signal?: AbortSignal
}

/** The size and length of a video, without decoding it. */
export async function readVideo(file: File): Promise<Source> {
  const mb = await import('mediabunny')
  const input = new mb.Input({source: new mb.BlobSource(file), formats: mb.ALL_FORMATS})
  try {
    return (await sourceOf(input, file.name)).source
  } finally {
    input.dispose()
  }
}

async function sourceOf(input: Input, name: string) {
  const track = await input.getPrimaryVideoTrack()
  if (!track) throw new Error(`${name} holds no video`)
  const [width, height] = [await track.getDisplayWidth(), await track.getDisplayHeight()]
  return {track, source: {width, height, duration: await track.computeDuration()}}
}

async function encodeRendition(
  mb: Mediabunny,
  input: Input,
  {crop, size, frameRate, keyFrameInterval, onProgress, signal}: {
    crop: Crop
    size: Size & {bitrate: number}
    frameRate: number | null
    keyFrameInterval: number
    onProgress: (progress: number) => void
    signal: AbortSignal
  },
): Promise<Blob> {
  const {target, output} = mp4Output(mb)
  const conversion = await mb.Conversion.init({
    input,
    output,
    tracks: 'primary',
    audio: {discard: true},
    video: {
      crop,
      width: size.width,
      height: size.height,
      fit: 'fill',
      allowTransformationMetadata: false,
      ...(frameRate && {frameRate}),
      codec: 'avc',
      quality: new mb.Quality({bitrate: size.bitrate}),
      keyFrameInterval,
      forceTranscode: true,
    },
    // The tags of the source can carry the position of the phone.
    tags: {},
    showWarnings: false,
  })
  if (!conversion.isValid) {
    const reasons = conversion.discardedTracks.map((track) => track.reason).join(', ')
    throw new Error(`This browser cannot encode the video (${reasons})`)
  }
  conversion.onProgress = onProgress
  const cancel = () => void conversion.cancel()
  signal.addEventListener('abort', cancel, {once: true})
  try {
    await conversion.execute()
  } catch (error) {
    signal.throwIfAborted()
    throw error
  } finally {
    signal.removeEventListener('abort', cancel)
  }
  return new Blob([bufferOf(target)], {type: 'video/mp4'})
}

/** Encodes again, lower, a version that came out over the budget. */
async function encodeWithin(
  budget: number,
  mb: Mediabunny,
  input: Input,
  options: Parameters<typeof encodeRendition>[2],
): Promise<Blob> {
  let {bitrate} = options.size
  const sizes: number[] = []
  // Encoders go over a low bitrate, that of Safari the most: each attempt asks for less than the last one missed by.
  for (const margin of [0.9, 0.75, 0.6, 0.45, 0.3]) {
    const blob = await encodeRendition(mb, input, {...options, size: {...options.size, bitrate}})
    if (blob.size <= budget) return blob
    sizes.push(blob.size)
    bitrate = Math.max(1000, Math.round((bitrate * budget * margin) / blob.size))
  }
  const {width} = options.size
  throw new Error(`The ${width} wide version weighs ${weight(Math.min(...sizes))} at least, over ${weight(Math.max(0, budget))}`)
}

function exportCanvas(canvas: HTMLCanvasElement | OffscreenCanvas, type: string, quality: number): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({type, quality})
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not export a poster'))),
      type,
      quality,
    ),
  )
}

/** WebP, or JPEG in Safari, which cannot write WebP and gives a heavy PNG instead. */
async function toStill(canvas: HTMLCanvasElement | OffscreenCanvas) {
  const still = await exportCanvas(canvas, 'image/webp', WEBP_QUALITY)
  return still.type === 'image/webp' ? still : exportCanvas(canvas, 'image/jpeg', JPEG_QUALITY)
}

/** Opens an MP4 made here. */
async function reopen(mb: Mediabunny, video: Blob) {
  const input = new mb.Input({source: new mb.BlobSource(video), formats: [mb.MP4]})
  const track = await input.getPrimaryVideoTrack()
  if (!track) throw new Error('The encoded video has no video track')
  return {input, track}
}

async function durationOf(mb: Mediabunny, video: Blob) {
  const {input, track} = await reopen(mb, video)
  try {
    return await track.computeDuration()
  } finally {
    input.dispose()
  }
}

/** Taken from a rendition, not from the source, so a still and the frame of its video are the same. */
async function grabPosters(mb: Mediabunny, video: Blob, times: number[]) {
  const {input, track} = await reopen(mb, video)
  try {
    const sink = new mb.CanvasSink(track)
    const posters: EncodedVideo['posters'] = []
    for (const time of times) {
      // A hair past the key frame: a timestamp stored as 1.99999 still lands on the frame at 2 s.
      const frame = await sink.getCanvas(time + 0.001)
      if (!frame) throw new Error(`No frame at ${time} s`)
      posters.push({time, blob: await toStill(frame.canvas)})
    }
    return posters
  } finally {
    input.dispose()
  }
}

/**
 * Encodes a video in the browser: H.264 renditions, stills in WebP (JPEG in Safari), and the sound as AAC of the same length.
 * Rejects once `signal` aborts.
 */
export async function encodeVideo(
  file: File,
  settings: PraxiSettings = {},
  {onProgress: report = () => {}, signal = new AbortController().signal}: EncodeOptions = {},
): Promise<EncodedVideo> {
  const resolved = resolveSettings(settings)
  const {frameRate, keyFrameInterval, posterTimes, aspectRatio, audio: sound} = resolved
  // A version encoded twice does not take the progress back.
  let reached = 0
  const onProgress = (progress: number) => report((reached = Math.max(reached, progress)))
  signal.throwIfAborted()
  const mb = await import('mediabunny')
  const input = new mb.Input({source: new mb.BlobSource(file), formats: mb.ALL_FORMATS})
  try {
    const {track, source} = await sourceOf(input, file.name)
    const crop = cropOf(source, aspectRatio)
    const sizes = renditionsOf(crop, resolved, source.duration)
    const budget = pictureBudget(resolved, source.duration)

    // One progress for the whole job: 80% for the videos by their pixels, then the stills and the sound.
    const pixels = sizes.reduce((sum, {width, height}) => sum + width * height, 0)
    let done = 0
    const renditions: EncodedVideo['renditions'] = []
    for (const size of sizes) {
      signal.throwIfAborted()
      const share = (0.8 * size.width * size.height) / pixels
      const blob = await encodeWithin(budget, mb, input, {
        ...{crop, size, frameRate, keyFrameInterval, signal},
        onProgress: (progress) => onProgress(done + share * progress),
      })
      renditions.push({width: size.width, height: size.height, blob})
      done += share
    }

    signal.throwIfAborted()
    const widest = renditions.at(-1)!
    const duration = await durationOf(mb, widest.blob)
    const still = renditions.at(-2) ?? widest
    const posters = await grabPosters(mb, still.blob, posterTimesOf(posterTimes, duration, frameRate))
    onProgress(0.85)

    signal.throwIfAborted()
    const rendered = sound && (await renderAudio(mb, input, {duration, loudness: sound.loudness, signal}))
    signal.throwIfAborted()
    const audio = rendered && (await encodeAudio(mb, rendered, sound.bitrate))
    signal.throwIfAborted()
    if (audio && sound.embed)
      for (const rendition of renditions) rendition.blob = await addSound(mb, rendition.blob, audio)
    signal.throwIfAborted()
    onProgress(1)

    return {
      ...{duration, renditions, posters},
      audio: sound?.embed ? null : audio || null,
      hasSound: Boolean(audio),
      width: widest.width,
      height: widest.height,
      source: {filename: file.name, width: source.width, height: source.height, size: file.size},
      hdr: await track.hasHighDynamicRange(),
    }
  } finally {
    input.dispose()
  }
}

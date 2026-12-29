// The Studio loads these styles.
import '@sanity/ui/styles.css'
import {ThemeProvider} from '@sanity/ui'
import {ToastProvider} from '@sanity/ui/toast'
import {buildTheme} from '@sanity/ui/theme'
import * as mb from 'mediabunny'
import {createElement as h} from 'react'
import {createRoot} from 'react-dom/client'

import {encodeVideo, readVideo} from '../../dist/encode.js'
import {createInput} from '../../dist/input.js'
import {uploads, writes} from './fake-sanity.js'

const source = async (name = 'source.mp4') => {
  const blob = await (await fetch(`/${name}`)).blob()
  return new File([blob], name, {type: blob.type})
}
const open = (blob) => new mb.Input({source: new mb.BlobSource(blob), formats: [mb.MP4, mb.QTFF]})

async function describeVideo({width, height, blob}) {
  const input = open(blob)
  const track = await input.getPrimaryVideoTrack()
  const keys = []
  let frames = 0
  for await (const packet of new mb.EncodedPacketSink(track).packets()) {
    frames++
    if (packet.type === 'key') keys.push(packet.timestamp)
  }
  return {
    frames,
    sound: (await input.getPrimaryAudioTrack()) && (await describeSound(blob)),
    ...{width, height, keys, codec: track.codec},
    tracks: (await input.getTracks()).length,
    duration: await track.computeDuration(),
    tags: JSON.stringify(await input.getMetadataTags()),
  }
}

async function describeSound(blob) {
  const track = await open(blob).getPrimaryAudioTrack()
  // As the player reads it: the start and the end of the tone tell whether it is in time with the picture.
  const buffer = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(await blob.arrayBuffer())
  const loud = (value) => Math.abs(value) > 0.02
  const data = buffer.getChannelData(0)
  const [first, last] = [data.findIndex(loud), data.findLastIndex(loud)]
  return {
    codec: track.codec,
    duration: await track.computeDuration(),
    ...{clickAt: first / buffer.sampleRate, endsAt: last / buffer.sampleRate},
  }
}

window.encode = async (settings, name) => {
  const progress = []
  const video = await encodeVideo(await source(name), settings, {onProgress: (value) => progress.push(value)})
  return {
    progress,
    video: {
      ...video,
      renditions: await Promise.all(video.renditions.map(describeVideo)),
      posters: await Promise.all(
        video.posters.map(async ({time, blob}) => ({time, type: blob.type, width: (await createImageBitmap(blob)).width})),
      ),
      audio: video.audio && (await describeSound(video.audio)),
    },
  }
}

function save(blob, name) {
  const link = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: name})
  link.click()
}

/** For try.js: encodes the video, saves the files, and describes them. */
window.tryVideo = async (settings) => {
  const file = await source()
  const video = await encodeVideo(file, settings)
  for (const {width, blob} of video.renditions) save(blob, `${width}.mp4`)
  for (const {time, blob} of video.posters) save(blob, `still-${time}.${blob.type.split('/')[1]}`)
  if (video.audio) save(video.audio, 'sound.m4a')
  return {
    source: {...(await readVideo(file)), size: file.size, hdr: video.hdr},
    duration: video.duration,
    renditions: await Promise.all(
      video.renditions.map(async (rendition) => {
        const {width, height, frames, duration} = await describeVideo(rendition)
        return {width, height, frames, duration, size: rendition.blob.size}
      }),
    ),
    stills: video.posters.map(({time, blob}) => ({time, size: blob.size})),
    sound: video.audio && {...(await describeSound(video.audio)), size: video.audio.size},
  }
}

async function drawn(blob) {
  const video = Object.assign(document.createElement('video'), {muted: true, playsInline: true, preload: 'auto'})
  const event = (name) =>
    new Promise((resolve, reject) => {
      video.addEventListener(name, resolve, {once: true})
      setTimeout(() => reject(new Error(`No ${name} from the ${blob.type}: ${video.error?.message ?? video.readyState}`)), 15_000)
    })
  const ready = event('loadeddata')
  video.src = URL.createObjectURL(blob)
  await ready
  const seeked = event('seeked')
  video.currentTime = 0.5
  await seeked
  const context = new OffscreenCanvas(16, 9).getContext('2d')
  context.drawImage(video, 0, 0, 16, 9)
  return context.getImageData(0, 0, 16, 9).data
}

/** Brightness and saturation, from 0 to 255. */
function tone(data) {
  let [light, colour] = [0, 0]
  for (let i = 0; i < data.length; i += 4) {
    const pixel = [...data.slice(i, i + 3)]
    light += pixel.reduce((sum, value) => sum + value) / 3
    colour += Math.max(...pixel) - Math.min(...pixel)
  }
  return {light: light / (data.length / 4), colour: colour / (data.length / 4)}
}

/** The tones the browser shows for a video, and for its encoded version. Null when it cannot decode the video. */
window.tones = async (name) => {
  const file = await source(name)
  if (!(await (await open(file).getPrimaryVideoTrack()).canDecode())) return null
  const before = tone(await drawn(file))
  const {hdr, renditions} = await encodeVideo(file, {renditions: ['source'], quality: 'high', audio: false})
  return {hdr, before, after: tone(await drawn(renditions[0].blob))}
}

window.encodedSizes = async (settings) =>
  (await encodeVideo(await source(), settings)).renditions.map(({blob}) => blob.size)

window.sourceFrames = async () => {
  const track = await open(await source()).getPrimaryVideoTrack()
  return (await track.computePacketStats()).packetCount
}

window.cancelEncode = async () => {
  const controller = new AbortController()
  const job = encodeVideo(await source(), {}, {signal: controller.signal, onProgress: () => controller.abort()})
  return job.then(() => 'finished', (error) => error.name)
}

const Input = createInput({audio: false})
const theme = buildTheme()
const root = createRoot(document.querySelector('main'))
window.show = (value, options) =>
  root.render(
    h(ThemeProvider, {theme}, h(ToastProvider, null, h(Input, {
      value,
      path: ['medias', {_key: 'a'}, 'video'],
      onChange: () => {},
      schemaType: {options: {renditions: [{width: 160, bitrate: 200_000}], ...options}},
    }))),
  )
window.show()
Object.assign(window, {uploads, writes, ready: true})

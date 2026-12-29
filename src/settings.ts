/** The rules of an encode, as pure functions: what the plugin is asked for, and the sizes that follow. */

export interface Rendition {
  width: number
  /** Bits per second, at the medium quality. Default: what the size of the picture calls for. */
  bitrate?: number
}

export type Quality = 'low' | 'medium' | 'high'

/** How a video is split into files. */
export interface PraxiSettings {
  /** The versions of the video, in any number: widths, `'source'` for the whole width, or `{width, bitrate}`. Default: 360, 540 and 720. */
  renditions?: (number | 'source' | Rendition)[]
  /** Half the bitrate, or nearly twice. Default: `medium`. */
  quality?: Quality
  /** Most bytes for each version: its bitrate is lowered to stay under. Default: no limit. */
  maxRenditionSize?: number
  /** Frames per second. `'source'` keeps those of the video. Default: 30. */
  frameRate?: number | 'source'
  /** Seconds between key frames, where a player can seek at once. Default: one on every still, 2 at most. */
  keyFrameInterval?: number
  /** Seconds of the stills, from which a video can start. Empty for none. Default: 0, 2 and 4. */
  posterTimes?: number[]
  /** Centred crop, such as `4:5`. Default: the whole picture. */
  aspectRatio?: string
  /**
   * `false` leaves the sound out. `loudness` is in LUFS, or `false` to keep the level of the source.
   * `embed` puts the sound in the MP4s, for a plain `<video>`, instead of its own file. Default: 160 kb/s at -16, apart.
   */
  audio?: {bitrate?: number; loudness?: number | false; embed?: boolean} | false
  /** Stores the original file too, as it is: its metadata can hold the position of the phone. Default: `false`. */
  original?: boolean
}

/** What an editor can choose for each video, in the order of the dialog. */
export const CHOICES = [
  ...(['renditions', 'quality', 'maxRenditionSize', 'aspectRatio', 'frameRate', 'posterTimes'] as const),
  ...(['audio', 'original'] as const),
]
export type Choice = (typeof CHOICES)[number]

/** The settings, and the rules of the field. */
export interface PraxiInputConfig extends PraxiSettings {
  /** What editors can change for each video: everything, nothing, or a list of settings. Default: `true`. */
  editorChoices?: boolean | Choice[]
  /** Heaviest video the field takes, in bytes. Default: no limit. */
  maxFileSize?: number
  /** Longest video the field takes, in seconds. Default: no limit. */
  maxDuration?: number
}

export interface Settings {
  renditions: Rendition[]
  quality: Quality
  maxRenditionSize: number | null
  frameRate: number | null
  keyFrameInterval: number
  posterTimes: number[]
  aspectRatio: number | null
  audio: {bitrate: number; loudness: number | false; embed: boolean} | null
  original: boolean
}

export interface Size {
  width: number
  height: number
}

export interface Source extends Size {
  /** Seconds. */
  duration: number
}

export interface Crop extends Size {
  left: number
  top: number
}

const DEFAULTS = {
  renditions: [360, 540, 720],
  quality: 'medium' as Quality,
  frameRate: 30,
  posterTimes: [0, 2, 4],
  audio: {bitrate: 160_000, loudness: -16, embed: false},
}

function ratioOf(value: string) {
  const [, width, height] = /^(\d+(?:\.\d+)?)[:/](\d+(?:\.\d+)?)$/.exec(value) ?? []
  const ratio = Number(width) / Number(height)
  if (!Number.isFinite(ratio) || ratio <= 0)
    throw new Error(`@brun-network/sanity-plugin-praxi: aspectRatio "${value}" is not like "4:5"`)
  return ratio
}

/** Later settings win: the plugin's, the field's, then the editor's. */
export function mergeSettings<T extends PraxiSettings>(...layers: (T | undefined)[]): T {
  const merged = {} as T
  for (const layer of layers)
    for (const [key, value] of Object.entries(layer ?? {}))
      if (value !== undefined) Object.assign(merged, {[key]: value})
  return merged
}

export function resolveSettings(merged: PraxiSettings): Settings {
  const {renditions = DEFAULTS.renditions, posterTimes = DEFAULTS.posterTimes, aspectRatio, audio} = merged
  if (!renditions.length) throw new Error('@brun-network/sanity-plugin-praxi: renditions is empty')
  const versions = renditions.map((entry) => {
    if (entry === 'source') return {width: Infinity}
    return typeof entry === 'number' ? {width: entry} : entry
  })
  if (!versions.every(({width}) => width > 0)) throw new Error('@brun-network/sanity-plugin-praxi: a rendition has no width')
  const {frameRate = DEFAULTS.frameRate, keyFrameInterval = keyFrameIntervalOf(posterTimes)} = merged
  if (!(keyFrameInterval > 0)) throw new Error('@brun-network/sanity-plugin-praxi: keyFrameInterval is not above 0')
  return {
    renditions: versions.sort((a, b) => a.width - b.width),
    quality: merged.quality ?? DEFAULTS.quality,
    maxRenditionSize: merged.maxRenditionSize ?? null,
    frameRate: frameRate === 'source' ? null : frameRate,
    keyFrameInterval,
    posterTimes: [...new Set(posterTimes)].sort((a, b) => a - b),
    aspectRatio: aspectRatio ? ratioOf(aspectRatio) : null,
    audio: audio === false ? null : {...DEFAULTS.audio, ...audio},
    original: merged.original ?? false,
  }
}

// H.264 stores colour for blocks of two by two pixels: odd sizes do not encode.
const even = (value: number) => Math.max(2, Math.round(value / 2) * 2)
const evenFloor = (value: number) => Math.max(2, Math.floor(value / 2) * 2)

/** The centred part of the picture that has the asked ratio. */
export function cropOf({width, height}: Size, ratio: number | null): Crop {
  const wide = ratio !== null && width / height > ratio
  const size = {
    width: evenFloor(wide ? height * ratio : width),
    height: evenFloor(ratio === null || wide ? height : width / ratio),
  }
  return {...size, left: Math.trunc((width - size.width) / 2), top: Math.trunc((height - size.height) / 2)}
}

const QUALITY: Record<Quality, number> = {low: 0.5, medium: 1, high: 1.8}

// 2.5 Mb/s for 720p. A larger picture needs fewer bits for each of its pixels.
const bitrateFor = ({width, height}: Size) => 2_500_000 * ((width * height) / (1280 * 720)) ** 0.8

/** The bytes left to the picture of each version, once its embedded sound is counted. */
export function pictureBudget({maxRenditionSize, audio}: Settings, duration: number): number {
  if (maxRenditionSize === null) return Infinity
  return maxRenditionSize - (audio?.embed ? (audio.bitrate / 8) * duration * 1.05 : 0)
}

/** The size and bitrate of each rendition, narrowest first. A small source is never scaled up. */
export function renditionsOf(crop: Size, settings: Settings, duration: number): (Size & {bitrate: number})[] {
  const sizes = new Map<number, Size & {bitrate: number}>()
  // Under the budget by a little: encoders aim at a bitrate, they do not hold it.
  const most = (pictureBudget(settings, duration) * 8 * 0.92) / duration
  for (const rendition of settings.renditions) {
    const width = even(Math.min(rendition.width, crop.width))
    if (sizes.has(width)) continue
    const size = {width, height: even((width * crop.height) / crop.width)}
    const share = Math.min(1, (width / rendition.width) ** 2)
    const wanted = (rendition.bitrate ? rendition.bitrate * share : bitrateFor(size)) * QUALITY[settings.quality]
    sizes.set(width, {...size, bitrate: Math.round(Math.max(10_000, Math.min(Math.max(100_000, wanted), most)))})
  }
  return [...sizes.values()]
}

/** The versions a video will have, with their weight in bytes, before any is made. */
export function estimate(source: Source, settings: Settings) {
  const sound = settings.audio?.embed ? settings.audio.bitrate : 0
  return renditionsOf(cropOf(source, settings.aspectRatio), settings, source.duration).map((rendition) => ({
    ...rendition,
    bytes: ((rendition.bitrate + sound) * source.duration) / 8,
  }))
}

export const weight = (bytes: number) =>
  bytes < 1e6 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1e6).toFixed(1)} MB`

/** Why the field does not take a video, or null. */
export function refusal(
  {size, duration}: {size: number; duration: number},
  {maxFileSize = Infinity, maxDuration = Infinity}: PraxiInputConfig,
): string | null {
  if (size > maxFileSize) return `It weighs ${weight(size)}. The limit is ${weight(maxFileSize)}.`
  if (duration > maxDuration) return `It lasts ${Math.ceil(duration)} s. The limit is ${maxDuration} s.`
  return null
}

/** Seconds between key frames, so that one lands on every poster time when they are whole or half seconds. */
export const keyFrameIntervalOf = (times: number[]) =>
  [2, 1].find((interval) => times.every((time) => time % interval === 0)) ?? 0.5

/** The poster times that exist in the video: at least one, unless none is asked. */
export function posterTimesOf(times: number[], duration: number, frameRate: number | null): number[] {
  const inside = times.filter((time) => time >= 0 && time <= duration - 1 / (frameRate ?? 24))
  return inside.length || !times.length ? inside : [0]
}

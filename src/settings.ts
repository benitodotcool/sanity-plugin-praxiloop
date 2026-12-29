/** The rules of an encode, as pure functions: what the plugin is asked for, and the sizes that follow. */

export interface Rendition {
  width: number
  /** Bits per second. */
  bitrate: number
}

export interface VideoLoopSettings {
  /** The MP4s to make, in any number. The widest is the HD of praxi. Default: 360, 540 and 720 wide. */
  renditions?: Rendition[]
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

export interface Settings {
  renditions: Rendition[]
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

export interface Crop extends Size {
  left: number
  top: number
}

const DEFAULTS = {
  renditions: [
    {width: 360, bitrate: 600_000},
    {width: 540, bitrate: 1_200_000},
    {width: 720, bitrate: 2_500_000},
  ],
  frameRate: 30,
  posterTimes: [0, 2, 4],
  audio: {bitrate: 160_000, loudness: -16, embed: false},
}

function ratioOf(value: string) {
  const [, width, height] = /^(\d+(?:\.\d+)?)[:/](\d+(?:\.\d+)?)$/.exec(value) ?? []
  const ratio = Number(width) / Number(height)
  if (!Number.isFinite(ratio) || ratio <= 0)
    throw new Error(`sanity-plugin-praxi: aspectRatio "${value}" is not like "4:5"`)
  return ratio
}

/** Later settings win: the plugin's, then the field's. */
export function resolveSettings(...layers: (VideoLoopSettings | undefined)[]): Settings {
  const merged: VideoLoopSettings = {}
  for (const layer of layers)
    for (const [key, value] of Object.entries(layer ?? {}))
      if (value !== undefined) Object.assign(merged, {[key]: value})
  const {renditions = DEFAULTS.renditions, posterTimes = DEFAULTS.posterTimes, aspectRatio, audio} = merged
  if (!renditions.length) throw new Error('sanity-plugin-praxi: renditions is empty')
  const {frameRate = DEFAULTS.frameRate, keyFrameInterval = keyFrameIntervalOf(posterTimes)} = merged
  if (!(keyFrameInterval > 0)) throw new Error('sanity-plugin-praxi: keyFrameInterval is not above 0')
  return {
    renditions: [...renditions].sort((a, b) => a.width - b.width),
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

/** The size of each rendition, narrowest first. A small source is never scaled up. */
export function renditionsOf(crop: Size, renditions: Rendition[]): (Size & {bitrate: number})[] {
  const sizes = new Map<number, Size & {bitrate: number}>()
  for (const rendition of renditions) {
    const width = even(Math.min(rendition.width, crop.width))
    const share = Math.min(1, (width / rendition.width) ** 2)
    if (!sizes.has(width))
      sizes.set(width, {
        width,
        height: even((width * crop.height) / crop.width),
        bitrate: Math.max(100_000, Math.round(rendition.bitrate * share)),
      })
  }
  return [...sizes.values()]
}

/** Seconds between key frames, so that one lands on every poster time when they are whole or half seconds. */
export const keyFrameIntervalOf = (times: number[]) =>
  [2, 1].find((interval) => times.every((time) => time % interval === 0)) ?? 0.5

/** The poster times that exist in the video: at least one, unless none is asked. */
export function posterTimesOf(times: number[], duration: number, frameRate: number | null): number[] {
  const inside = times.filter((time) => time >= 0 && time <= duration - 1 / (frameRate ?? 24))
  return inside.length || !times.length ? inside : [0]
}

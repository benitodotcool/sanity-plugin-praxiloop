/** The choices of an editor for one video, as the dialog holds them, and the settings they make. */

import {resolveSettings} from './settings.ts'
import type {PraxiSettings, Quality} from './settings.ts'

export interface Draft {
  widths: number[]
  quality: Quality
  /** Megabytes, as typed. Empty for no limit. */
  maxSize: string
  /** Empty for the whole picture. */
  aspectRatio: string
  /** `source`, or a number. */
  frameRate: string
  /** Seconds, separated by commas. */
  posterTimes: string
  sound: 'file' | 'embed' | 'none'
  evenLoudness: boolean
  original: boolean
}

/** `most` is the width of the video: wider versions become that one. */
export function draftOf(settings: PraxiSettings, most: number): Draft {
  const {renditions, quality, maxRenditionSize, frameRate, posterTimes, audio, original} = resolveSettings(settings)
  return {
    widths: [...new Set(renditions.map(({width}) => Math.min(width, most)))],
    quality,
    maxSize: maxRenditionSize === null ? '' : String(maxRenditionSize / 1e6),
    aspectRatio: settings.aspectRatio ?? '',
    frameRate: String(frameRate ?? 'source'),
    posterTimes: posterTimes.join(', '),
    sound: audio ? (audio.embed ? 'embed' : 'file') : 'none',
    evenLoudness: audio?.loudness !== false,
    original,
  }
}

const numbers = (list: string) => list.split(/[\s,;]+/).filter(Boolean).map(Number)

/** What is wrong in a draft, or null. */
export function mistake({widths, maxSize, posterTimes}: Draft): string | null {
  if (!widths.length) return 'Choose at least one version.'
  if (maxSize.trim() && !(Number(maxSize) > 0)) return 'The heaviest weight is a number of MB.'
  if (!numbers(posterTimes).every((time) => time >= 0)) return 'The stills are seconds, such as 0, 2, 4.'
  return null
}

/** The settings of a draft without mistake. What the dialog does not show comes from `base`. */
export function settingsOf(draft: Draft, base: PraxiSettings, most: number): PraxiSettings {
  const {renditions, audio} = resolveSettings(base)
  const wasEven = audio?.loudness || undefined
  return {
    ...base,
    renditions: draft.widths.map((width) => renditions.find((known) => Math.min(known.width, most) === width) ?? {width}),
    quality: draft.quality,
    maxRenditionSize: draft.maxSize.trim() ? Number(draft.maxSize) * 1e6 : undefined,
    aspectRatio: draft.aspectRatio || undefined,
    frameRate: draft.frameRate === 'source' ? 'source' : Number(draft.frameRate),
    posterTimes: numbers(draft.posterTimes),
    audio: draft.sound !== 'none' && {
      ...(audio && {bitrate: audio.bitrate}),
      ...(draft.evenLoudness ? wasEven && {loudness: wasEven} : {loudness: false}),
      embed: draft.sound === 'embed',
    },
    original: draft.original,
  }
}

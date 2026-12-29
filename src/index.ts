import {definePlugin} from 'sanity'

import {videoLoopType} from './schema.ts'
import type {VideoLoopSettings} from './settings.ts'

/** Adds the `videoLoop` field: drop a video, it is encoded in the browser and stored in your assets. */
export const videoLoops = definePlugin<VideoLoopSettings | void>((settings) => ({
  name: 'sanity-plugin-praxi',
  schema: {types: [videoLoopType(settings ?? {})]},
}))

export {encodeVideo} from './encode.ts'
export type {EncodedVideo, EncodeOptions} from './encode.ts'
export {uploadVideo} from './document.ts'
export type {UploadOptions, VideoLoopValue} from './document.ts'
export type {Rendition, VideoLoopSettings} from './settings.ts'

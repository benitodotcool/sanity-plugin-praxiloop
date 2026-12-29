import {definePlugin} from 'sanity'

import {praxiVideoType} from './schema.ts'
import type {PraxiSettings} from './settings.ts'

/** Adds the `praxiVideo` field: drop a video, it is encoded in the browser and stored in your assets. */
export const praxi = definePlugin<PraxiSettings | void>((settings) => ({
  name: 'sanity-plugin-praxi',
  schema: {types: [praxiVideoType(settings ?? {})]},
}))

export {encodeVideo} from './encode.ts'
export type {EncodedVideo, EncodeOptions} from './encode.ts'
export {uploadVideo} from './document.ts'
export type {UploadOptions, PraxiVideoValue} from './document.ts'
export type {Rendition, PraxiSettings} from './settings.ts'

import {definePlugin} from 'sanity'

import {praxiVideoType} from './schema.ts'
import type {PraxiInputConfig} from './settings.ts'

/** Adds the `praxi.video` type: drop a video, it is split into light files in the browser and stored in your assets. */
export const praxiInput = definePlugin<PraxiInputConfig | void>((config) => ({
  name: '@brun-network/sanity-plugin-praxi',
  schema: {types: [praxiVideoType(config ?? {})]},
}))

export {uploadVideo} from './document.ts'
export type {PraxiVideoValue, UploadOptions} from './document.ts'
export {encodeVideo} from './encode.ts'
export type {EncodedVideo, EncodeOptions} from './encode.ts'
export type {Choice, PraxiInputConfig, PraxiSettings, Quality, Rendition} from './settings.ts'

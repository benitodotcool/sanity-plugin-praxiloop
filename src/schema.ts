import {VideoIcon} from '@sanity/icons/Video'
import {defineArrayMember, defineField, defineType} from 'sanity'
import type {ObjectDefinition} from 'sanity'

import {createInput} from './input.tsx'
import type {VideoLoopSettings} from './settings.ts'

declare module 'sanity' {
  interface IntrinsicDefinitions {
    videoLoop: Omit<ObjectDefinition, 'type' | 'fields' | 'options'> & {
      type: 'videoLoop'
      /** Settings for this field alone. They win over those of the plugin. */
      options?: VideoLoopSettings
    }
  }
}

/** The `videoLoop` type: every file of one video. The field writes it, editors never fill it by hand. */
export const videoLoopType = (settings: VideoLoopSettings) =>
  defineType({
    name: 'videoLoop',
    title: 'Video loop',
    type: 'object',
    icon: VideoIcon,
    components: {input: createInput(settings)},
    fields: [
      defineField({name: 'duration', title: 'Duration (s)', type: 'number'}),
      defineField({name: 'width', title: 'Width', type: 'number'}),
      defineField({name: 'height', title: 'Height', type: 'number'}),
      defineField({
        name: 'renditions',
        title: 'Renditions',
        type: 'array',
        of: [
          defineArrayMember({
            name: 'rendition',
            title: 'Rendition',
            type: 'object',
            fields: [
              defineField({name: 'width', title: 'Width', type: 'number'}),
              defineField({name: 'height', title: 'Height', type: 'number'}),
              defineField({name: 'file', title: 'File', type: 'file', options: {accept: 'video/mp4'}}),
            ],
          }),
        ],
      }),
      defineField({
        name: 'posters',
        title: 'Posters',
        type: 'array',
        of: [
          defineArrayMember({
            name: 'poster',
            title: 'Poster',
            type: 'object',
            fields: [
              defineField({name: 'time', title: 'Time (s)', type: 'number'}),
              defineField({name: 'image', title: 'Image', type: 'image'}),
            ],
          }),
        ],
      }),
      defineField({name: 'audio', title: 'Sound', type: 'file', options: {accept: 'audio/mp4'}}),
      defineField({name: 'hasSound', title: 'Has sound', type: 'boolean'}),
      defineField({
        name: 'source',
        title: 'Source file',
        type: 'object',
        fields: [
          defineField({name: 'filename', title: 'File name', type: 'string'}),
          defineField({name: 'width', title: 'Width', type: 'number'}),
          defineField({name: 'height', title: 'Height', type: 'number'}),
          defineField({name: 'size', title: 'Size (bytes)', type: 'number'}),
          defineField({name: 'file', title: 'Original', type: 'file'}),
        ],
      }),
    ],
    preview: {
      select: {title: 'source.filename', duration: 'duration', media: 'posters.0.image'},
      prepare: ({title, duration, media}) => ({
        title: title ?? 'No video',
        subtitle: duration ? `${Math.round(duration)} s` : undefined,
        media,
      }),
    },
  })

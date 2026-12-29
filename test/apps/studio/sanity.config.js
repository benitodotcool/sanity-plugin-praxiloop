import {defineConfig, defineField, defineType} from 'sanity'
import {structureTool} from 'sanity/structure'
import {praxiInput} from '@brun-network/sanity-plugin-praxi'

const film = defineType({
  name: 'film',
  title: 'Film',
  type: 'document',
  fields: [
    defineField({name: 'title', title: 'Title', type: 'string'}),
    defineField({name: 'video', title: 'Video', type: 'praxi.video'}),
  ],
  preview: {select: {title: 'title', media: 'video.posters.0.image'}},
})

export default defineConfig({
  title: 'praxi tests',
  projectId: process.env.SANITY_STUDIO_PROJECT_ID,
  dataset: process.env.SANITY_STUDIO_DATASET,
  plugins: [structureTool(), praxiInput()],
  schema: {types: [film]},
})

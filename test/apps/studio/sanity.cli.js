import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  api: {projectId: process.env.SANITY_STUDIO_PROJECT_ID, dataset: process.env.SANITY_STUDIO_DATASET},
  // The plugin is linked from this repository, which has its own copies.
  vite: {resolve: {dedupe: ['react', 'react-dom', 'sanity', '@sanity/ui', 'styled-components']}},
})

import {getFilms} from './videos.js'

const {SANITY_STUDIO_PROJECT_ID, SANITY_STUDIO_DATASET, SANITY_STUDIO_API_HOST} = import.meta.env

export const films = await getFilms({
  projectId: SANITY_STUDIO_PROJECT_ID,
  dataset: SANITY_STUDIO_DATASET,
  apiHost: SANITY_STUDIO_API_HOST,
})

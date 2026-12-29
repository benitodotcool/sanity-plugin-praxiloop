import {PraxiVideo} from '@brun-network/praxi/react'

import {getFilms} from '../../videos.js'

export default async function Page() {
  const films = await getFilms({
    projectId: process.env.SANITY_STUDIO_PROJECT_ID,
    dataset: process.env.SANITY_STUDIO_DATASET,
    apiHost: process.env.SANITY_STUDIO_API_HOST,
  })
  return films.map(({title, clip}) => (
    <section key={clip.id}>
      <h2>{title}</h2>
      <PraxiVideo clip={clip} style={{width: 360, aspectRatio: '16 / 9'}} />
    </section>
  ))
}

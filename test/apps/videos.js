/** The videos of the test dataset, as every app reads them. */
import {CLIP} from '@brun-network/praxi/sanity'

export const QUERY = `*[_type == "film" && defined(video.renditions)] | order(_createdAt desc) {title, "clip": video{${CLIP}}}`

export async function getFilms({projectId, dataset, apiHost}) {
  const url = new URL(`/v2026-12-01/data/query/${dataset}`, apiHost || `https://${projectId}.api.sanity.io`)
  url.searchParams.set('query', QUERY)
  const response = await fetch(url, {cache: 'no-store'})
  if (!response.ok) throw new Error(`Sanity answered ${response.status}`)
  return (await response.json()).result
}

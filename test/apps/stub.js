/** A dataset of one film, answered as Sanity does: the apps are tested without a project or a network. */
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {evaluate, parse} from 'groq-js'

const FIXTURES = new URL('../browser/fixtures/', import.meta.url)
const file = (_ref) => ({_type: 'file', asset: {_type: 'reference', _ref}})

export async function startStub(port) {
  const origin = `http://localhost:${port}`
  const dataset = [
    {_id: 'video-1', _type: 'sanity.fileAsset', url: `${origin}/source.mp4`},
    {
      _id: 'film',
      _type: 'film',
      title: 'Test film',
      // The value that the field writes.
      video: {
        ...{_type: 'praxi.video', duration: 3, width: 640, height: 360, hasSound: false, posters: []},
        renditions: [{_key: 'w640', _type: 'rendition', width: 640, height: 360, file: file('video-1')}],
        source: {filename: 'source.mp4', width: 640, height: 360, size: 1},
      },
    },
  ]
  const video = await readFile(new URL('source.mp4', FIXTURES))
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, origin)
    response.setHeader('access-control-allow-origin', '*')
    response.setHeader('access-control-allow-headers', '*')
    if (url.pathname === '/source.mp4') {
      response.setHeader('content-type', 'video/mp4')
      return response.end(video)
    }
    const value = await evaluate(parse(url.searchParams.get('query')), {dataset})
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify({result: await value.get()}))
  })
  await new Promise((resolve) => server.listen(port, resolve))
  return {origin, close: () => server.close()}
}

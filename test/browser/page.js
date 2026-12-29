import {createReadStream} from 'node:fs'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {basename, extname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import * as playwright from 'playwright'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const TYPES = {'.css': 'text/css', '.js': 'text/javascript', '.mov': 'video/quicktime', '.mp4': 'video/mp4', '.wasm': 'application/wasm'}

const FIXTURES = join(HERE, 'fixtures')
export const SOURCE = join(FIXTURES, 'source.mp4')
export const HDR = join(FIXTURES, 'hdr.mov')

/** Opens the page of app.js, which holds the field and the encoder. It serves `video` as /source.mp4. */
export async function openPage(engine, {video = SOURCE, channel} = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'plugin-'))
  await build({
    entryPoints: [join(HERE, 'app.js')],
    outdir: folder,
    bundle: true,
    splitting: true,
    format: 'esm',
    alias: {sanity: join(HERE, 'fake-sanity.js')},
    define: {'process.env.NODE_ENV': '"development"'},
    logLevel: 'error',
  })
  const server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.setHeader('content-type', 'text/html')
      return response.end('<!doctype html><link rel="stylesheet" href="/app.css"><main></main><script type="module" src="/app.js"></script>')
    }
    const name = basename(request.url)
    response.setHeader('content-type', TYPES[extname(name)] ?? 'application/octet-stream')
    if (name === 'source.mp4') return createReadStream(video).pipe(response)
    response.end(await readFile(join(name.endsWith('.mov') ? FIXTURES : folder, name)).catch(() => ''))
  })
  await new Promise((resolve) => server.listen(0, resolve))
  const browser = await playwright[engine].launch({channel})
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`http://localhost:${server.address().port}`)
  await page.waitForFunction(() => window.ready)
  const close = async () => {
    await browser.close()
    server.close()
    await rm(folder, {recursive: true, force: true})
  }
  return {page, errors, close}
}

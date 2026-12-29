import assert from 'node:assert/strict'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {basename, extname, join} from 'node:path'
import {after, afterEach, before, test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import * as playwright from 'playwright'

// BROWSER=webkit runs the same tests on the engine of Safari.
const engine = process.env.BROWSER ?? 'chromium'
// Safari cannot write WebP.
const still = engine === 'webkit' ? 'jpeg' : 'webp'
const HERE = fileURLToPath(new URL('.', import.meta.url))
const SOURCE = join(HERE, 'fixtures/source.mp4')
const TYPES = {'.css': 'text/css', '.js': 'text/javascript', '.mp4': 'video/mp4', '.wasm': 'application/wasm'}

let folder, server, browser, page
const errors = []

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'plugin-'))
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
  server = createServer(async (request, response) => {
    if (request.url === '/') {
      response.setHeader('content-type', 'text/html')
      return response.end('<!doctype html><link rel="stylesheet" href="/app.css"><main></main><script type="module" src="/app.js"></script>')
    }
    const name = basename(request.url)
    response.setHeader('content-type', TYPES[extname(name)] ?? 'application/octet-stream')
    response.end(await readFile(name === 'source.mp4' ? SOURCE : join(folder, name)).catch(() => ''))
  })
  await new Promise((resolve) => server.listen(0, resolve))
  browser = await playwright[engine].launch()
  page = await browser.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`http://localhost:${server.address().port}`)
  await page.waitForFunction(() => window.ready)
})
after(async () => {
  await browser?.close()
  server?.close()
  await rm(folder, {recursive: true, force: true})
})
afterEach(() => assert.deepEqual(errors.splice(0), []))

test('encodes the renditions, the stills and the sound of a video', async () => {
  const {video, progress} = await page.evaluate(() =>
    encode({aspectRatio: '4:5', renditions: [96, 160, 720].map((width) => ({width, bitrate: 200_000}))}),
  )
  const {renditions, posters, audio, ...rest} = video
  assert.deepEqual(
    renditions.map(({width, height, codec, tracks}) => ({width, height, codec, tracks})),
    [[96, 120], [160, 200], [288, 360]].map(([width, height]) => ({width, height, codec: 'avc', tracks: 1})),
  )
  assert.deepEqual([rest.width, rest.height, rest.hdr], [288, 360, false])
  assert.ok(Math.abs(rest.duration - 3) < 0.05, `${rest.duration} s`)
  for (const {duration, keys, tags} of renditions) {
    assert.ok(Math.abs(duration - rest.duration) < 0.001)
    assert.ok([0, 2].every((time) => keys.some((key) => Math.abs(key - time) < 0.001)), `key frames at ${keys}`)
    assert.ok(!tags.includes('48.85'), 'the position is gone')
  }
  assert.deepEqual(posters.map(({time, type, width}) => [time, type, width]), [[0, `image/${still}`, 160], [2, `image/${still}`, 160]])
  // The source's sound is a second short: it is padded.
  assert.equal(audio.codec, 'aac')
  assert.ok(Math.abs(audio.duration - rest.duration) < 0.001, `${audio.duration} s of sound`)
  assert.ok(Math.abs(audio.clickAt) < 0.002, `the sound starts ${audio.clickAt} s late`)
  assert.equal(progress.at(-1), 1)
  assert.ok(progress.every((value, n) => n === 0 || value >= progress[n - 1]), 'the progress never goes back')
})

test('keeps the frames of the source, embeds the sound and makes no still, when asked', async () => {
  const {video} = await page.evaluate(() =>
    encode({
      ...{renditions: [{width: 96, bitrate: 200_000}], frameRate: 'source', posterTimes: [], keyFrameInterval: 1},
      audio: {embed: true, loudness: false},
    }),
  )
  const [{duration, frames, keys, sound, tracks}] = video.renditions
  assert.deepEqual([video.posters, video.audio, video.hasSound, tracks], [[], null, true, 2])
  assert.equal(frames, await page.evaluate(() => sourceFrames()))
  assert.ok([0, 1, 2].every((time) => keys.some((key) => Math.abs(key - time) < 0.05)), `key frames at ${keys}`)
  assert.equal(sound.codec, 'aac')
  assert.ok(Math.abs(sound.duration - duration) < 0.05, `${sound.duration} s of sound for ${duration} s`)
  assert.ok(Math.abs(sound.clickAt) < 0.002, `the sound starts ${sound.clickAt} s late`)
})

test('keeps a version under the heaviest weight', async () => {
  const [free] = await page.evaluate(() => encodedSizes({renditions: ['source'], audio: false}))
  assert.ok(free > 200_000, `${free} bytes without a limit`)
  const sizes = await page.evaluate(() => encodedSizes({renditions: ['source'], maxRenditionSize: 200_000, audio: false}))
  assert.equal(sizes.length, 1)
  assert.ok(sizes[0] <= 200_000, `${sizes[0]} bytes`)
  // Every encoder has a floor. Over the limit, no file is better than a heavier one.
  await assert.rejects(
    page.evaluate(() => encodedSizes({renditions: ['source'], maxRenditionSize: 2000, audio: false})),
    /640 wide version weighs \d+ KB at least, over 2 KB/,
  )
})

test('stops when it is cancelled', async () => {
  assert.equal(await page.evaluate(() => cancelEncode()), 'AbortError')
})

test('the field encodes, uploads, and writes to the version the editor is in', async () => {
  await page.setInputFiles('input[type=file]', SOURCE)
  // The field asks for one version of 160; the editor adds one of 200, and takes the stills down to one.
  const dialog = page.getByRole('dialog')
  // The dialog takes the focus just after it shows: text typed before that is lost.
  await dialog.locator(':focus').waitFor()
  await dialog.getByPlaceholder('Another width').fill('200')
  await dialog.getByRole('button', {name: 'Add'}).click()
  await dialog.getByLabel('Stills (seconds)').fill('0')
  await dialog.getByText(/^200 × 112, about/).waitFor()
  await dialog.getByRole('button', {name: 'Import', exact: true}).click()
  await page.getByText(/source\.mp4: \d+%/).waitFor()
  await page.waitForFunction(() => writes.length === 1, null, {timeout: 60_000})
  const [{id, value}] = await page.evaluate(() => writes)
  assert.equal(id, 'versions.rSummer.abc')
  const video = value['medias[_key=="a"].video']
  assert.equal(video._type, 'praxi.video')
  assert.deepEqual(video.renditions.map(({_key, width, height}) => [_key, width, height]), [['w160', 160, 90], ['w200', 200, 112]])
  assert.deepEqual(video.posters.map(({_key, time}) => [_key, time]), [['t0', 0]])
  // The plugin asks for no sound.
  assert.equal(video.audio, undefined)
  assert.equal(video.source.filename, 'source.mp4')
  assert.deepEqual(await page.evaluate(() => uploads.map(({filename}) => filename)), [
    'source-160.mp4',
    'source-200.mp4',
    `source-poster-0.${still}`,
  ])
  await page.evaluate((next) => show(next), video)
  await page.getByText('3.0 s, no sound').waitFor()
  await page.getByText('Replace').waitFor()
})

test('takes a video at once without choices, and refuses one over the limits', async () => {
  await page.evaluate(() => show(undefined, {editorChoices: false, maxDuration: 1}))
  await page.setInputFiles('input[type=file]', SOURCE)
  await page.getByText('It lasts 3 s. The limit is 1 s.').waitFor()
  assert.equal(await page.evaluate(() => writes.length), 1)

  await page.evaluate(() => show(undefined, {editorChoices: false}))
  await page.setInputFiles('input[type=file]', SOURCE)
  await page.waitForFunction(() => writes.length === 2, null, {timeout: 60_000})
  assert.equal(await page.getByRole('dialog').count(), 0)
})

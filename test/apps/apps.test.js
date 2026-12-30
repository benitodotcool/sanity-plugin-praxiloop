/** Every app shows the film and plays it. `LIVE=1` reads the project of .env instead of the stub. */
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {after, before, test} from 'node:test'
import * as playwright from 'playwright'

import {APPS, at, start} from './start.js'
import {startStub} from './stub.js'

const live = Boolean(process.env.LIVE)
const DOTENV = new URL('.env', import.meta.url)
let stub, browser

before(async () => {
  if (live) {
    if (existsSync(DOTENV)) process.loadEnvFile(DOTENV)
  } else {
    stub = await startStub(4320)
    Object.assign(process.env, {
      SANITY_STUDIO_PROJECT_ID: 'stub',
      SANITY_STUDIO_DATASET: 'test',
      SANITY_STUDIO_API_HOST: stub.origin,
    })
  }
  browser = await playwright[process.env.BROWSER ?? 'chromium'].launch()
})
after(async () => {
  await browser?.close()
  stub?.close()
})

/** Starts an app, and gives its address once it answers. */
async function run(name, t) {
  const output = []
  // Its own group: stopping it stops what it started.
  const app = start(name, {stdio: ['ignore', 'pipe', 'pipe'], detached: true})
  for (const stream of [app.stdout, app.stderr]) stream.on('data', (chunk) => output.push(chunk))
  t.after(() => app.exitCode === null && process.kill(-app.pid))
  const url = `http://localhost:${APPS[name].port}`
  const end = Date.now() + 90_000
  while (Date.now() < end && app.exitCode === null) {
    if ((await fetch(url).catch(() => null))?.ok) return url
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`${name} does not answer:\n${output.join('')}`)
}

for (const name of ['html', 'react', 'vue', 'next', 'nuxt'])
  test(`${name} plays the film`, async (t) => {
    const url = await run(name, t)
    const page = await browser.newPage()
    t.after(() => page.close())
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(url)
    if (live) await page.locator('h2').first().waitFor()
    else await page.getByRole('heading', {name: 'Test film'}).waitFor()
    await page.getByRole('button', {name: 'Play'}).first().click()
    // The player holds one element for each file, and switches between them.
    await page.waitForFunction(() =>
      [...document.querySelectorAll('video')].some((video) => video.currentTime > 1),
    )
    assert.deepEqual(errors, [])
  })

test('the Studio builds with the plugin', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'studio-'))
  t.after(() => rmSync(folder, {recursive: true, force: true}))
  execFileSync(at('node_modules/.bin/sanity'), ['build', folder, '--yes'], {cwd: at('studio'), stdio: 'pipe'})
  assert.ok(existsSync(join(folder, 'index.html')))
})

// These commands load the config in Node, not in a browser.
test('the Sanity CLI reads the schema', () => {
  execFileSync(at('node_modules/.bin/sanity'), ['schema', 'validate'], {cwd: at('studio'), stdio: 'pipe'})
})

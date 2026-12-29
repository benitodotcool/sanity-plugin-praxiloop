// Encodes any video as the field would: node test/browser/try.js film.mov '{"renditions": [360, 720]}'
// CHANNEL=chrome opens the real Chrome, which decodes HEVC. BROWSER=webkit opens the engine of Safari.
import {mkdir, writeFile} from 'node:fs/promises'
import {basename, extname, join} from 'node:path'

import {openPage} from './page.js'

const [video, settings = '{}'] = process.argv.slice(2)
const folder = join('try', basename(video, extname(video)))
const {page, errors, close} = await openPage(process.env.BROWSER ?? 'chromium', {video, channel: process.env.CHANNEL})
await mkdir(folder, {recursive: true})
page.on('download', (download) => download.saveAs(join(folder, download.suggestedFilename())))
page.setDefaultTimeout(0)
const started = Date.now()
try {
  const report = await page.evaluate((options) => tryVideo(options), JSON.parse(settings))
  report.seconds = (Date.now() - started) / 1000
  await page.waitForTimeout(1000)
  await writeFile(join(folder, 'report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} catch (error) {
  console.error(error.message, errors)
  process.exitCode = 1
} finally {
  await close()
}

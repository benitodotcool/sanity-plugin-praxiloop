import assert from 'node:assert/strict'
import {test} from 'node:test'

import {draftOf, mistake, settingsOf} from '../src/draft.ts'
import {resolveSettings} from '../src/settings.ts'

test('a draft left as it is keeps the settings of the field', () => {
  for (const settings of [
    {},
    {audio: false, original: true, posterTimes: []},
    {audio: {bitrate: 96_000, loudness: -20, embed: true}, aspectRatio: '3:2', frameRate: 'source'},
    {audio: {loudness: false}, renditions: [200, {width: 900, bitrate: 1_000_000}], quality: 'high', keyFrameInterval: 5},
    {maxRenditionSize: 1_500_000, frameRate: 12},
  ]) {
    const kept = settingsOf(draftOf(settings, 1920), settings, 1920)
    assert.deepEqual(resolveSettings(kept), resolveSettings(settings))
  }
})

test('shows versions wider than the video as the video itself', () => {
  assert.deepEqual(draftOf({renditions: [360, 720, 1080, 'source']}, 640).widths, [360, 640])
})

test('takes the choices of the editor', () => {
  const draft = {...draftOf({}, 1920), widths: [480], maxSize: '1.5', posterTimes: '3, 1', sound: 'embed', evenLoudness: false}
  const settings = resolveSettings(settingsOf(draft, {}, 1920))
  assert.deepEqual(settings.renditions, [{width: 480}])
  assert.equal(settings.maxRenditionSize, 1_500_000)
  assert.deepEqual(settings.posterTimes, [1, 3])
  assert.deepEqual(settings.audio, {bitrate: 160_000, loudness: false, embed: true})
})

test('says what is wrong', () => {
  const draft = draftOf({}, 1920)
  assert.equal(mistake(draft), null)
  assert.match(mistake({...draft, widths: []}), /version/)
  assert.match(mistake({...draft, maxSize: 'big'}), /MB/)
  assert.match(mistake({...draft, posterTimes: '0, two'}), /stills/)
})

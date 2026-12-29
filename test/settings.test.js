import assert from 'node:assert/strict'
import {test} from 'node:test'

import {cropOf, keyFrameIntervalOf, posterTimesOf, renditionsOf, resolveSettings} from '../src/settings.ts'

test('the settings of the field win over those of the plugin', () => {
  const settings = resolveSettings({frameRate: 25, aspectRatio: '1:1'}, {aspectRatio: '4:5', posterTimes: [2, 0, 2]})
  assert.equal(settings.frameRate, 25)
  assert.equal(settings.aspectRatio, 0.8)
  assert.deepEqual(settings.posterTimes, [0, 2])
  assert.deepEqual(settings.renditions.map(({width}) => width), [360, 540, 720])
  assert.deepEqual(settings.audio, {bitrate: 160_000, loudness: -16, embed: false})
  assert.equal(settings.original, false)
})

test('part of the sound settings, or none', () => {
  assert.deepEqual(resolveSettings({audio: {loudness: -14}}).audio, {bitrate: 160_000, loudness: -14, embed: false})
  assert.equal(resolveSettings({audio: {loudness: false}}).audio.loudness, false)
  assert.equal(resolveSettings({audio: false}).audio, null)
})

test('refuses settings it cannot follow', () => {
  assert.throws(() => resolveSettings({aspectRatio: 'square'}), /not like "4:5"/)
  assert.throws(() => resolveSettings({renditions: []}), /empty/)
  assert.throws(() => resolveSettings({keyFrameInterval: 0}), /above 0/)
})

test('crops around the centre, on even sizes', () => {
  assert.deepEqual(cropOf({width: 1080, height: 1920}, 4 / 5), {width: 1080, height: 1350, left: 0, top: 285})
  assert.deepEqual(cropOf({width: 1920, height: 1080}, 4 / 5), {width: 864, height: 1080, left: 528, top: 0})
  assert.deepEqual(cropOf({width: 641, height: 361}, null), {width: 640, height: 360, left: 0, top: 0})
})

test('never scales a video up, and lowers the bitrate with the size', () => {
  const asked = [360, 540, 720].map((width) => ({width, bitrate: 1_000_000}))
  assert.deepEqual(renditionsOf({width: 480, height: 600}, asked), [
    {width: 360, height: 450, bitrate: 1_000_000},
    {width: 480, height: 600, bitrate: 790_123},
  ])
})

test('a key frame lands on every still', () => {
  assert.equal(keyFrameIntervalOf([0, 2, 4]), 2)
  assert.equal(keyFrameIntervalOf([0, 3]), 1)
  assert.equal(keyFrameIntervalOf([0, 1.5]), 0.5)
  assert.equal(resolveSettings({posterTimes: [0, 3]}).keyFrameInterval, 1)
  assert.equal(resolveSettings({posterTimes: [0, 3], keyFrameInterval: 5}).keyFrameInterval, 5)
})

test('stills past the end are left out', () => {
  assert.deepEqual(posterTimesOf([0, 2, 4], 3, 30), [0, 2])
  assert.deepEqual(posterTimesOf([2], 1, 30), [0])
  assert.deepEqual(posterTimesOf([], 3, null), [])
})

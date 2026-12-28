import assert from 'node:assert/strict'
import {test} from 'node:test'

import {integratedLoudness, loudnessGain} from '../src/loudness.ts'

const sine = (amplitude, seconds = 3, hertz = 997) =>
  Float32Array.from({length: 48_000 * seconds}, (_, i) => amplitude * Math.sin((2 * Math.PI * hertz * i) / 48_000))

test('a full scale 997 Hz tone measures -3.01 LUFS, the reference of BS.1770', () => {
  assert.ok(Math.abs(integratedLoudness([sine(1)]) + 3.01) < 0.05)
})

test('the gain brings a sound to the target', () => {
  const quiet = sine(0.02)
  const gain = loudnessGain([quiet], -16)
  assert.ok(Math.abs(integratedLoudness([quiet.map((value) => value * gain)]) + 16) < 0.05)
})

test('the gain keeps the highest sample under the ceiling', () => {
  const clicks = sine(0.01)
  clicks[1000] = 0.9
  assert.ok(0.9 * loudnessGain([clicks], -10) <= 10 ** (-1.5 / 20) + 1e-6)
})

test('silence is left as it is', () => {
  assert.equal(loudnessGain([new Float32Array(48_000)], -16), 1)
})

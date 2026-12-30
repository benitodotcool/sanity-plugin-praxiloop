import assert from 'node:assert/strict'
import {test} from 'node:test'

import {jobStore, runJob} from '../src/jobs.ts'

const tick = () => new Promise((resolve) => setTimeout(resolve))

test('one job at a time, and the next one starts even after a failure', async () => {
  const steps = []
  let finish
  const first = runJob({key: 'a', name: 'a'}, async (onProgress) => {
    onProgress(0.5)
    await new Promise((resolve) => (finish = resolve))
    throw new Error('broken')
  })
  const second = runJob({key: 'b', name: 'b'}, async () => void steps.push('b'))
  await tick()
  assert.deepEqual(jobStore.get().map(({key, progress}) => [key, progress]), [['a', 0.5], ['b', null]])
  assert.deepEqual(steps, [])
  finish()
  await assert.rejects(first, /broken/)
  assert.equal(await second, true)
  assert.deepEqual(jobStore.get(), [])
})

test('a job cancelled while it waits leaves at once and never starts', async () => {
  let finish
  let started = false
  const first = runJob({key: 'a', name: 'a'}, () => new Promise((resolve) => (finish = resolve)))
  const second = runJob({key: 'b', name: 'b'}, async () => void (started = true))
  await tick()
  jobStore.get()[1].cancel()
  assert.equal(await second, false)
  assert.deepEqual(jobStore.get().map(({key}) => key), ['a'])
  finish()
  assert.equal(await first, true)
  await tick()
  assert.equal(started, false)
})

test('a cancelled job leaves at once, and the next one waits for its task to end', async () => {
  const steps = []
  let finish
  const first = runJob({key: 'a', name: 'a'}, async (onProgress, signal) => {
    await new Promise((resolve) => (finish = resolve))
    onProgress(0.9)
    steps.push(`a ends, cancelled: ${signal.aborted}`)
  })
  await tick()
  jobStore.get()[0].cancel()
  assert.equal(await first, false)
  assert.deepEqual(jobStore.get(), [])
  // The same field imports again at once: same key.
  const again = runJob({key: 'a', name: 'a'}, async () => void steps.push('a starts again'))
  await tick()
  assert.deepEqual(jobStore.get().map(({key, progress}) => [key, progress]), [['a', null]])
  finish()
  assert.equal(await again, true)
  assert.deepEqual(steps, ['a ends, cancelled: true', 'a starts again'])
})

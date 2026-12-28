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

test('a job cancelled while it waits never starts', async () => {
  let finish
  const first = runJob({key: 'a', name: 'a'}, () => new Promise((resolve) => (finish = resolve)))
  const second = runJob({key: 'b', name: 'b'}, () => assert.fail('started'))
  await tick()
  jobStore.get()[1].cancel()
  finish()
  assert.equal(await first, true)
  assert.equal(await second, false)
})

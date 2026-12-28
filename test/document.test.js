import assert from 'node:assert/strict'
import {test} from 'node:test'

import {targetId, writeValue} from '../src/document.ts'

/** Records what a transaction holds. */
function fakeClient(documents = {}) {
  const calls = []
  const transaction = {
    createIfNotExists: (document) => (calls.push(['create', document]), transaction),
    patch: (id, build) => (build({set: (value) => calls.push(['set', id, value])}), transaction),
    commit: async () => calls.push(['commit']),
  }
  return {calls, transaction: () => transaction, getDocument: async (id) => documents[id]}
}
const value = {_type: 'videoLoop'}
const write = async (client, id, liveEdit = false) =>
  writeValue(client, {id, type: 'series', path: 'medias[_key=="a"].video', liveEdit}, value)
const SET = {'medias[_key=="a"].video': value}

test('writes where the editor is', () => {
  assert.equal(targetId('abc'), 'drafts.abc')
  assert.equal(targetId('drafts.abc'), 'drafts.abc')
  assert.equal(targetId('versions.rSummer.abc'), 'versions.rSummer.abc')
  assert.equal(targetId('drafts.abc', true), 'abc')
  assert.equal(targetId('versions.rSummer.abc', true), 'versions.rSummer.abc')
})

test('makes the draft from the published document', async () => {
  const client = fakeClient({abc: {_id: 'abc', _type: 'series', _rev: '1', _updatedAt: 'x', title: 'Market'}})
  await write(client, 'abc')
  assert.deepEqual(client.calls, [
    ['create', {_id: 'drafts.abc', _type: 'series', title: 'Market'}],
    ['set', 'drafts.abc', SET],
    ['commit'],
  ])
})

test('makes a new draft when nothing is published', async () => {
  const client = fakeClient()
  await write(client, 'drafts.abc')
  assert.deepEqual(client.calls[0], ['create', {_id: 'drafts.abc', _type: 'series'}])
})

test('in a release, writes to its version and makes no document', async () => {
  const client = fakeClient()
  await write(client, 'versions.rSummer.abc')
  assert.deepEqual(client.calls, [['set', 'versions.rSummer.abc', SET], ['commit']])
})

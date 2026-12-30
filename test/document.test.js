import assert from 'node:assert/strict'
import {test} from 'node:test'

import {targetId, uploadVideo, writeValue} from '../src/document.ts'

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
const value = {_type: 'praxi.video'}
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

test('keeps the key of a video that is itself the item of an array', async () => {
  const client = fakeClient()
  await writeValue(client, {id: 'versions.r.abc', type: 'series', path: 'medias[_key=="a"]', liveEdit: false}, value)
  assert.deepEqual(client.calls[0], ['set', 'versions.r.abc', {'medias[_key=="a"]': {_key: 'a', _type: 'praxi.video'}}])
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

test('uploads the files alone, with the original if asked', async () => {
  const names = []
  const upload = async (kind, blob, {filename}) => (names.push(filename), {_id: `${kind}-${filename}`})
  const client = {assets: {upload}}
  const blob = new Blob(['x'], {type: 'video/mp4'})
  const encoded = {
    ...{duration: 1, width: 360, height: 640, posters: [], audio: null, hasSound: true, hdr: false},
    renditions: [{width: 360, height: 640, blob}],
    source: {filename: 'market.mov', width: 1080, height: 1920, size: 1},
  }
  const value = await uploadVideo(client, encoded)
  assert.deepEqual(names, ['market-360.mp4'])
  assert.deepEqual([value.hasSound, value.audio, value.source], [true, undefined, encoded.source])

  const kept = await uploadVideo(client, encoded, {original: new File(['x'], 'market.mov')})
  assert.equal(kept.source.file.asset._ref, 'file-market.mov')
})

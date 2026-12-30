import assert from 'node:assert/strict'
import {test} from 'node:test'

import {currentPath, discardVideo, itemPath, targetId, uploadVideo, writeValue} from '../src/document.ts'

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
  const medias = [{_key: 'a'}]
  const client = fakeClient({abc: {_id: 'abc', _type: 'series', _rev: '1', _updatedAt: 'x', title: 'Market', medias}})
  await write(client, 'abc')
  assert.deepEqual(client.calls, [
    ['create', {_id: 'drafts.abc', _type: 'series', title: 'Market', medias}],
    ['set', 'drafts.abc', SET],
    ['commit'],
  ])
})

test('writes to a draft that exists without making it again', async () => {
  const client = fakeClient({'drafts.abc': {_id: 'drafts.abc', _type: 'series', medias: [{_key: 'a'}]}})
  await write(client, 'abc')
  assert.deepEqual(client.calls, [['set', 'drafts.abc', SET], ['commit']])
})

test('finds an item that moved to another array, by its key', () => {
  const document = {
    title: 'Market',
    medias: [{_key: 'a'}, {_key: 'folder', items: [{_key: 'b', video: {renditions: [{_key: 'w360'}]}}]}],
    covers: [{_key: 'w360'}, {_key: 'twice'}],
    more: [{_key: 'twice'}],
  }
  assert.equal(currentPath(document, 'video'), 'video')
  assert.equal(currentPath(document, 'hero.video'), 'hero.video')
  assert.equal(currentPath(document, 'medias[_key=="a"].video'), 'medias[_key=="a"].video')
  assert.equal(currentPath(document, 'medias[_key=="b"].video'), 'medias[_key=="folder"].items[_key=="b"].video')
  assert.equal(currentPath(document, 'medias[_key=="b"]'), 'medias[_key=="folder"].items[_key=="b"]')
  assert.equal(currentPath(document, 'medias[_key=="gone"].video'), null)
  // The same key in two arrays: the item stays where it was when it is still there, and is lost otherwise.
  assert.equal(currentPath(document, 'covers[_key=="twice"]'), 'covers[_key=="twice"]')
  assert.equal(currentPath(document, 'medias[_key=="twice"]'), null)
})

test('the job of a video follows its item, not the array that holds it', () => {
  assert.equal(itemPath('video'), 'video')
  assert.equal(itemPath('hero.video'), 'hero.video')
  assert.equal(itemPath('medias[_key=="a"].video'), '[_key=="a"].video')
  assert.equal(itemPath('medias[_key=="folder"].items[_key=="b"]'), '[_key=="b"]')
})

test('writes a video where its item is now, when it moved during the import', async () => {
  const medias = [{_key: 'folder', items: [{_key: 'a'}]}]
  const client = fakeClient({'drafts.abc': {_id: 'drafts.abc', _type: 'series', medias}})
  await write(client, 'drafts.abc')
  assert.deepEqual(client.calls, [
    ['set', 'drafts.abc', {'medias[_key=="folder"].items[_key=="a"].video': value}],
    ['commit'],
  ])
})

test('says so when the item of a video was removed during the import', async () => {
  const client = fakeClient({'drafts.abc': {_id: 'drafts.abc', _type: 'series', medias: []}})
  await assert.rejects(write(client, 'drafts.abc'), /no longer in the document/)
  assert.deepEqual(client.calls, [])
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

/** A client whose assets say when they were made, as Sanity does, and that records what is deleted. */
function assetClient({failing = [], slow = [], had = [], used = []} = {}) {
  const deleted = []
  const upload = async (kind, blob, {filename}) => {
    await new Promise((resolve) => setTimeout(resolve, slow.includes(filename) ? 30 : 1))
    if (failing.includes(filename)) throw new Error(`no ${filename}`)
    const made = new Date(Date.now() - (had.includes(filename) ? 3_600_000 : 0))
    return {_id: `${kind}-${filename}`, _createdAt: made.toISOString().replace(/\.\d+Z$/, 'Z')}
  }
  const remove = async (id) => {
    if (used.includes(id)) throw new Error(`${id} is in use`)
    deleted.push(id)
  }
  return {deleted, assets: {upload}, delete: remove}
}
const mp4 = new Blob(['x'], {type: 'video/mp4'})
const film = {
  ...{duration: 1, width: 720, height: 1280, hasSound: true, hdr: false},
  renditions: [
    {width: 360, height: 640, blob: mp4},
    {width: 720, height: 1280, blob: mp4},
  ],
  posters: [{time: 0, blob: new Blob(['x'], {type: 'image/jpeg'})}],
  audio: new Blob(['x'], {type: 'audio/mp4'}),
  source: {filename: 'market.mov', width: 1080, height: 1920, size: 1},
}
const FILES = ['file-market-360.mp4', 'file-market-720.mp4', 'file-market.m4a', 'image-market-poster-0.jpeg']

test('a failed upload deletes the files it made, the ones still on their way too', async () => {
  const client = assetClient({failing: ['market.m4a'], slow: ['market-720.mp4']})
  await assert.rejects(uploadVideo(client, film), /no market\.m4a/)
  assert.deepEqual(client.deleted.sort(), FILES.filter((id) => id !== 'file-market.m4a'))
})

test('an upload aborted on its way deletes its files', async () => {
  const client = assetClient()
  const controller = new AbortController()
  const upload = uploadVideo(client, film, {signal: controller.signal, onProgress: () => controller.abort()})
  await assert.rejects(upload, {name: 'AbortError'})
  assert.deepEqual(client.deleted.sort(), FILES)
})

test('a video that is not written after all loses its files, not the ones that were there before', async () => {
  const client = assetClient({had: ['market.mov'], used: ['image-market-poster-0.jpeg']})
  const value = await uploadVideo(client, film, {original: new File(['x'], 'market.mov')})
  assert.deepEqual(client.deleted, [])
  await discardVideo(client, value)
  assert.deepEqual(client.deleted.sort(), FILES.filter((id) => id !== 'image-market-poster-0.jpeg'))
  await discardVideo(client, value)
  assert.equal(client.deleted.length, 3)
})

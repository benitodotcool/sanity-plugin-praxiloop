import type {SanityClient} from 'sanity'

import type {EncodedVideo} from './encode.ts'

interface AssetField {
  _type: 'file' | 'image'
  asset: {_type: 'reference'; _ref: string}
}

/** The value of a `praxi.video` field. */
export interface PraxiVideoValue {
  _type: 'praxi.video'
  duration: number
  width: number
  height: number
  renditions: {_key: string; _type: 'rendition'; width: number; height: number; file: AssetField}[]
  posters: {_key: string; _type: 'poster'; time: number; image: AssetField}[]
  /** The sound in its own file. */
  audio?: AssetField
  /** True too when the sound is in the renditions. */
  hasSound: boolean
  source: EncodedVideo['source'] & {file?: AssetField}
}

const reference = (_type: 'file' | 'image', _ref: string): AssetField => ({_type, asset: {_type: 'reference', _ref}})

const publishedId = (id: string) => id.replace(/^drafts\./, '').replace(/^versions\.[^.]+\./, '')

/** The document the editor is writing in: the version of the open release, the published one, or the draft. */
export function targetId(id: string, liveEdit = false) {
  if (id.startsWith('versions.')) return id
  return liveEdit ? publishedId(id) : `drafts.${publishedId(id)}`
}

export interface UploadOptions {
  /** The original file, to store it too. */
  original?: File
  /** From 0 to 1. */
  onProgress?: (progress: number) => void
  signal?: AbortSignal
}

// How far the clock of the editor may run ahead of the one of Sanity.
const CLOCK_DRIFT = 60_000

/** The assets each upload made, by the value it returned. */
const madeBy = new WeakMap<PraxiVideoValue, string[]>()

// One by one: Sanity refuses to delete an asset a document still uses, and that one stays.
const discard = (client: SanityClient, ids: string[]) => Promise.allSettled(ids.map((id) => client.delete(id)))

/** Deletes the files an upload made, when its value is not written after all. */
export async function discardVideo(client: SanityClient, value: PraxiVideoValue) {
  await discard(client, madeBy.get(value) ?? [])
  madeBy.delete(value)
}

/**
 * Uploads every file of an encoded video to your assets, and returns the value of the field, for you to write.
 * An upload that fails or is aborted deletes the files it made.
 */
export async function uploadVideo(
  client: SanityClient,
  video: EncodedVideo,
  {original, onProgress = () => {}, signal = new AbortController().signal}: UploadOptions = {},
): Promise<PraxiVideoValue> {
  const name = video.source.filename.replace(/\.[^.]*$/, '')
  const total = video.renditions.length + video.posters.length + (video.audio ? 1 : 0) + (original ? 1 : 0)
  let done = 0
  // For the same bytes Sanity gives back the asset it has: only one made since is this upload's to delete.
  const since = Date.now() - CLOCK_DRIFT
  const made: string[] = []
  const sent: Promise<unknown>[] = []
  const upload = (kind: 'file' | 'image', blob: Blob, filename: string) => {
    const one = (async () => {
      signal.throwIfAborted()
      const asset = await client.assets.upload(kind, blob, {filename, contentType: blob.type})
      if (Date.parse(asset._createdAt) >= since) made.push(asset._id)
      onProgress(++done / total)
      return reference(kind, asset._id)
    })()
    sent.push(one)
    return one
  }
  try {
    const [renditions, posters, audio, file] = await Promise.all([
      Promise.all(
        video.renditions.map(async ({width, height, blob}) => ({
          ...{_key: `w${width}`, _type: 'rendition' as const, width, height},
          file: await upload('file', blob, `${name}-${width}.mp4`),
        })),
      ),
      Promise.all(
        video.posters.map(async ({time, blob}) => ({
          ...{_key: `t${String(time).replace('.', '_')}`, _type: 'poster' as const, time},
          image: await upload('image', blob, `${name}-poster-${time}.${blob.type.split('/')[1]}`),
        })),
      ),
      video.audio && upload('file', video.audio, `${name}.m4a`),
      original && upload('file', original, original.name),
    ])
    signal.throwIfAborted()
    const {duration, width, height, hasSound} = video
    const value: PraxiVideoValue = {
      ...{_type: 'praxi.video' as const, duration, width, height, renditions, posters, hasSound},
      ...(audio && {audio}),
      source: {...video.source, ...(file && {file})},
    }
    madeBy.set(value, made)
    return value
  } catch (error) {
    // The uploads on their way cannot be stopped: they end first, so that none is left behind.
    await Promise.allSettled(sent)
    await discard(client, made)
    throw error
  }
}

/** The path of every item of an array that has this key, anywhere in `value`. */
function pathsOf(value: unknown, key: string, path = ''): string[] {
  if (Array.isArray(value))
    return value.flatMap((item: unknown, index) => {
      const itemKey = (item as {_key?: unknown} | null)?._key
      const at = typeof itemKey === 'string' ? `${path}[_key=="${itemKey}"]` : `${path}[${index}]`
      return [...(itemKey === key ? [at] : []), ...pathsOf(item, key, at)]
    })
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([name, child]) => pathsOf(child, key, path ? `${path}.${name}` : name))
}

/** Where a field is now: an item moved to another array is found by its key. Null when the item is gone. */
export function currentPath(document: unknown, path: string): string | null {
  const [, item, key, rest = ''] = /^(.*\[_key=="([^"]+)"\])(.*)$/s.exec(path) ?? []
  if (!item || !key) return path
  const [found, ...others] = pathsOf(document, key)
  if (found === item || others.includes(item)) return path
  return found !== undefined && !others.length ? found + rest : null
}

/** The part of a path that follows its item when the item moves to another array. */
export const itemPath = (path: string) => path.slice(Math.max(0, path.lastIndexOf('[_key==')))

/** Writes through the client, not through the form: the encode can outlive the field. */
export async function writeValue(
  client: SanityClient,
  {id, type, path, liveEdit}: {id: string; type: string; path: string; liveEdit: boolean},
  value: PraxiVideoValue,
) {
  const target = targetId(id, liveEdit)
  const transaction = client.transaction()
  let document = await client.getDocument(target)
  if (!document && !target.startsWith('versions.')) {
    if (target !== publishedId(id)) document = await client.getDocument(publishedId(id))
    const {_rev, _createdAt, _updatedAt, ...content} = document ?? {_id: target, _type: type}
    transaction.createIfNotExists({...content, _id: target, _type: type})
  }
  // Setting a field of an item that is gone does nothing, and says nothing.
  const place = document ? currentPath(document, path) : path
  if (place === null) throw new Error('Its field is no longer in the document: it was removed during the import.')
  // An item of an array is replaced whole: without its key, Sanity would lock the array.
  const _key = /\[_key=="([^"]+)"\]$/.exec(place)?.[1]
  await transaction.patch(target, (patch) => patch.set({[place]: _key ? {_key, ...value} : value})).commit()
}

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

/** Uploads every file of an encoded video to your assets, and returns the value of the field, for you to write. */
export async function uploadVideo(
  client: SanityClient,
  video: EncodedVideo,
  {original, onProgress = () => {}, signal = new AbortController().signal}: UploadOptions = {},
): Promise<PraxiVideoValue> {
  const name = video.source.filename.replace(/\.[^.]*$/, '')
  const total = video.renditions.length + video.posters.length + (video.audio ? 1 : 0) + (original ? 1 : 0)
  let done = 0
  const upload = async (kind: 'file' | 'image', blob: Blob, filename: string) => {
    signal.throwIfAborted()
    const asset = await client.assets.upload(kind, blob, {filename, contentType: blob.type})
    onProgress(++done / total)
    return reference(kind, asset._id)
  }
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
  const {duration, width, height, hasSound} = video
  return {
    ...{_type: 'praxi.video' as const, duration, width, height, renditions, posters, hasSound},
    ...(audio && {audio}),
    source: {...video.source, ...(file && {file})},
  }
}

/** Writes through the client, not through the form: the encode can outlive the field. */
export async function writeValue(
  client: SanityClient,
  {id, type, path, liveEdit}: {id: string; type: string; path: string; liveEdit: boolean},
  value: PraxiVideoValue,
) {
  const target = targetId(id, liveEdit)
  const transaction = client.transaction()
  if (!target.startsWith('versions.')) {
    const published = target === publishedId(id) ? null : await client.getDocument(publishedId(id))
    const {_rev, _createdAt, _updatedAt, ...content} = published ?? {_id: target, _type: type}
    transaction.createIfNotExists({...content, _id: target, _type: type})
  }
  // An item of an array is replaced whole: without its key, Sanity would lock the array.
  const _key = /\[_key=="([^"]+)"\]$/.exec(path)?.[1]
  await transaction.patch(target, (patch) => patch.set({[path]: _key ? {_key, ...value} : value})).commit()
}

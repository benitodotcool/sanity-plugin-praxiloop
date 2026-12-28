import type {SanityClient} from 'sanity'

import type {EncodedVideo} from './encode.ts'

interface AssetField {
  _type: 'file' | 'image'
  asset: {_type: 'reference'; _ref: string}
}

/** The value of a `videoLoop` field. */
export interface VideoLoopValue {
  _type: 'videoLoop'
  duration: number
  width: number
  height: number
  renditions: {_key: string; _type: 'rendition'; width: number; height: number; file: AssetField}[]
  posters: {_key: string; _type: 'poster'; time: number; image: AssetField}[]
  audio?: AssetField
  source: EncodedVideo['source']
}

const reference = (_type: 'file' | 'image', _ref: string): AssetField => ({_type, asset: {_type: 'reference', _ref}})

const publishedId = (id: string) => id.replace(/^drafts\./, '').replace(/^versions\.[^.]+\./, '')

/** The document the editor is writing in: the version of the open release, the published one, or the draft. */
export function targetId(id: string, liveEdit = false) {
  if (id.startsWith('versions.')) return id
  return liveEdit ? publishedId(id) : `drafts.${publishedId(id)}`
}

/** Uploads every file of an encoded video, and returns the value that points to them. */
export async function uploadVideo(
  client: SanityClient,
  video: EncodedVideo,
  {onProgress, signal}: {onProgress: (progress: number) => void; signal: AbortSignal},
): Promise<VideoLoopValue> {
  const name = video.source.filename.replace(/\.[^.]*$/, '')
  const total = video.renditions.length + video.posters.length + (video.audio ? 1 : 0)
  let done = 0
  const upload = async (kind: 'file' | 'image', blob: Blob, filename: string) => {
    signal.throwIfAborted()
    const asset = await client.assets.upload(kind, blob, {filename, contentType: blob.type})
    onProgress(++done / total)
    return reference(kind, asset._id)
  }
  const [renditions, posters, audio] = await Promise.all([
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
  ])
  const {duration, width, height, source} = video
  return {_type: 'videoLoop', duration, width, height, renditions, posters, ...(audio && {audio}), source}
}

/** Writes through the client, not through the form: the encode can outlive the field. */
export async function writeValue(
  client: SanityClient,
  {id, type, path, liveEdit}: {id: string; type: string; path: string; liveEdit: boolean},
  value: VideoLoopValue,
) {
  const target = targetId(id, liveEdit)
  const transaction = client.transaction()
  if (!target.startsWith('versions.')) {
    const published = target === publishedId(id) ? null : await client.getDocument(publishedId(id))
    const {_rev, _createdAt, _updatedAt, ...content} = published ?? {_id: target, _type: type}
    transaction.createIfNotExists({...content, _id: target, _type: type})
  }
  await transaction.patch(target, (patch) => patch.set({[path]: value})).commit()
}

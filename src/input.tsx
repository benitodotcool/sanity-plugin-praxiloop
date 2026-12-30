import {CloseIcon} from '@sanity/icons/Close'
import {TrashIcon} from '@sanity/icons/Trash'
import {UploadIcon} from '@sanity/icons/Upload'
import {Box, Button, Card, Flex, Stack, Text} from '@sanity/ui'
import {useToast} from '@sanity/ui/toast'
import {useEffect, useRef, useState, useSyncExternalStore} from 'react'
import type {DragEvent} from 'react'
import {pathToString, unset, useClient, useFormValue, useSchema} from 'sanity'
import type {ObjectInputProps, SanityClient} from 'sanity'

import {discardVideo, itemPath, uploadVideo, writeValue} from './document.ts'
import type {PraxiVideoValue} from './document.ts'
import {choicesOf, ImportDialog} from './dialog.tsx'
import {encodeVideo, readVideo} from './encode.ts'
import {jobStore, runJob} from './jobs.ts'
import {mergeSettings, refusal, weight} from './settings.ts'
import type {PraxiInputConfig, PraxiSettings, Source} from './settings.ts'

const API_VERSION = '2025-02-19'
/** Safari converts HDR frames without their wider colours. */
const PALE_HDR = typeof navigator !== 'undefined' && navigator.vendor?.startsWith('Apple') === true

/** Share of the progress the encoding takes; the upload has the rest. */
const ENCODING = 0.9

interface FileInfo {
  _id: string
  url: string
  size: number
}

/** The URL and size of the files of a video, null until they are known. */
function useFiles(client: SanityClient, value: Partial<PraxiVideoValue> | undefined) {
  const ids = [
    ...(value?.renditions ?? []).map(({file}) => file?.asset?._ref),
    ...(value?.posters ?? []).slice(0, 1).map(({image}) => image?.asset?._ref),
  ].filter((id) => id !== undefined)
  const key = ids.join()
  const [files, setFiles] = useState<FileInfo[] | null>(null)
  useEffect(() => {
    let current = true
    setFiles(null)
    if (key)
      client
        .fetch<FileInfo[]>('*[_id in $ids]{_id, url, size}', {ids: key.split(',')})
        .then((found) => current && setFiles(found))
        .catch((error: unknown) => console.error(error))
    return () => {
      current = false
    }
  }, [client, key])
  return (id: string | undefined) => files?.find((file) => file._id === id)
}

function Preview({client, value}: {client: SanityClient; value: Partial<PraxiVideoValue>}) {
  const fileOf = useFiles(client, value)
  const renditions = value.renditions ?? []
  const smallest = fileOf(renditions[0]?.file?.asset?._ref)
  const poster = fileOf(value.posters?.[0]?.image?.asset?._ref)
  return (
    <Flex gap={3} align="center">
      <video
        key={smallest?.url}
        src={smallest?.url}
        poster={poster && `${poster.url}?w=160`}
        width={72}
        style={{display: 'block', aspectRatio: `${value.width ?? 1} / ${value.height ?? 1}`, objectFit: 'cover'}}
        autoPlay
        loop
        muted
        playsInline
      />
      <Stack gap={3}>
        <Text size={1} weight="medium">
          {value.source?.filename ?? 'Video'}
        </Text>
        <Text size={1} muted>
          {(value.duration ?? 0).toFixed(1)} s, {value.hasSound ? 'with sound' : 'no sound'}
        </Text>
        <Text size={1} muted>
          {renditions
            .map(({width, file}) => {
              const size = fileOf(file?.asset?._ref)?.size
              return size === undefined ? `${width}` : `${width}: ${weight(size)}`
            })
            .join(', ')}
        </Text>
      </Stack>
    </Flex>
  )
}

/** The input of the `praxi.video` type, with the config of the plugin. */
export function createInput(pluginConfig: PraxiInputConfig) {
  return function PraxiVideoInput({onChange, path, readOnly, schemaType, value}: ObjectInputProps) {
    const client = useClient({apiVersion: API_VERSION})
    const toast = useToast()
    const id = useFormValue(['_id']) as string
    const type = useFormValue(['_type']) as string
    const liveEdit = Boolean((useSchema().get(type) as {liveEdit?: boolean} | undefined)?.liveEdit)
    const field = pathToString(path)
    // One job per field and per version of the document. It follows an item that moves to another array.
    const key = `${id.replace(/^drafts\./, '')}:${itemPath(field)}`
    const job = useSyncExternalStore(jobStore.subscribe, jobStore.get).find((entry) => entry.key === key)
    const [over, setOver] = useState(false)
    const [asking, setAsking] = useState<{file: File; source: Source} | null>(null)
    const config = mergeSettings(pluginConfig, schemaType.options as PraxiInputConfig | undefined)
    const picker = useRef<HTMLInputElement>(null)
    const video = value as Partial<PraxiVideoValue> | undefined
    const filled = Boolean(video?.renditions?.length)

    const fail = (file: File, error: unknown) => {
      console.error(error)
      toast.push({
        status: 'error',
        title: `Could not import ${file.name}`,
        description: error instanceof Error ? error.message : String(error),
      })
    }

    /** Checks a video, then asks the editor how to split it, when there is something to choose. */
    async function receive(file: File | undefined) {
      if (!file || job || readOnly) return
      if (!file.type.startsWith('video/')) {
        toast.push({status: 'warning', title: `${file.name} is not a video`})
        return
      }
      try {
        const source = await readVideo(file)
        const reason = refusal({size: file.size, duration: source.duration}, config)
        if (reason) toast.push({status: 'warning', title: `${file.name} is too much for this field`, description: reason})
        else if (choicesOf(config).length) setAsking({file, source})
        else await start(file, config)
      } catch (error) {
        fail(file, error)
      }
    }

    async function start(file: File, settings: PraxiSettings) {
      setAsking(null)
      try {
        await runJob({key, name: file.name}, async (onProgress, signal) => {
          const encoded = await encodeVideo(file, settings, {
            onProgress: (progress) => onProgress(progress * ENCODING),
            signal,
          })
          if (encoded.hdr && PALE_HDR)
            toast.push({
              status: 'warning',
              title: `${file.name} is an HDR video`,
              description: 'Safari makes its colours paler. Import it from Chrome to keep them.',
            })
          const uploaded = await uploadVideo(client, encoded, {
            ...(settings.original && {original: file}),
            onProgress: (progress) => onProgress(ENCODING + progress * (1 - ENCODING)),
            signal,
          })
          try {
            signal.throwIfAborted()
            await writeValue(client, {id, type, path: field, liveEdit}, uploaded)
          } catch (error) {
            // No field took the video: its files would stay in the assets, used by nothing.
            await discardVideo(client, uploaded)
            throw error
          }
        })
      } catch (error) {
        fail(file, error)
      }
    }

    function hold(event: DragEvent, inside: boolean) {
      event.preventDefault()
      event.stopPropagation()
      setOver(inside && !readOnly)
    }

    return (
      <>
        <Card
          padding={3}
          radius={2}
          border
          tone={over ? 'primary' : 'default'}
          style={{borderStyle: 'dashed'}}
          onDragOver={(event) => hold(event, true)}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            hold(event, false)
            void receive(event.dataTransfer.files[0])
          }}
        >
          <Flex gap={3} align="center">
            <Box flex={1}>
              {job ? (
                <Text size={1} role="status">
                  {job.progress === null
                    ? `${job.name} waits for the video before it`
                    : `${job.name}: ${Math.round(job.progress * 100)}%`}
                  . Keep this tab open.
                </Text>
              ) : filled && video ? (
                <Preview client={client} value={video} />
              ) : (
                <Text size={1} muted>
                  Drop a video here
                </Text>
              )}
            </Box>
            {job && <Button icon={CloseIcon} mode="ghost" text="Cancel" onClick={job.cancel} />}
            {!job && !readOnly && (
              <Button
                icon={UploadIcon}
                mode="ghost"
                text={filled ? 'Replace' : 'Select'}
                onClick={() => picker.current?.click()}
              />
            )}
            {!job && !readOnly && filled && (
              <Button icon={TrashIcon} mode="bleed" tone="critical" title="Remove" onClick={() => onChange(unset())} />
            )}
          </Flex>
          <input
            ref={picker}
            type="file"
            accept="video/*"
            hidden
            onChange={(event) => {
              void receive(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </Card>
        {asking && (
          <ImportDialog
            {...asking}
            config={config}
            onCancel={() => setAsking(null)}
            onImport={(settings) => void start(asking.file, settings)}
          />
        )}
      </>
    )
  }
}

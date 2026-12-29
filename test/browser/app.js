// The Studio loads these styles.
import '@sanity/ui/styles.css'
import {ThemeProvider} from '@sanity/ui'
import {ToastProvider} from '@sanity/ui/toast'
import {buildTheme} from '@sanity/ui/theme'
import * as mb from 'mediabunny'
import {createElement as h} from 'react'
import {createRoot} from 'react-dom/client'

import {encodeVideo} from '../../dist/encode.js'
import {createInput} from '../../dist/input.js'
import {uploads, writes} from './fake-sanity.js'

const source = async () => new File([await (await fetch('/source.mp4')).blob()], 'source.mp4', {type: 'video/mp4'})
const open = (blob) => new mb.Input({source: new mb.BlobSource(blob), formats: [mb.MP4]})

async function describeVideo({width, height, blob}) {
  const input = open(blob)
  const track = await input.getPrimaryVideoTrack()
  const keys = []
  let frames = 0
  for await (const packet of new mb.EncodedPacketSink(track).packets()) {
    frames++
    if (packet.type === 'key') keys.push(packet.timestamp)
  }
  return {
    frames,
    sound: (await input.getPrimaryAudioTrack()) && (await describeSound(blob)),
    ...{width, height, keys, codec: track.codec},
    tracks: (await input.getTracks()).length,
    duration: await track.computeDuration(),
    tags: JSON.stringify(await input.getMetadataTags()),
  }
}

async function describeSound(blob) {
  const track = await open(blob).getPrimaryAudioTrack()
  // As the player reads it: the start of the tone tells whether the encoder's silence was skipped.
  const buffer = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(await blob.arrayBuffer())
  const first = buffer.getChannelData(0).findIndex((value) => Math.abs(value) > 0.02)
  return {codec: track.codec, duration: await track.computeDuration(), clickAt: first / buffer.sampleRate}
}

window.encode = async (settings) => {
  const progress = []
  const video = await encodeVideo(await source(), settings, {onProgress: (value) => progress.push(value)})
  return {
    progress,
    video: {
      ...video,
      renditions: await Promise.all(video.renditions.map(describeVideo)),
      posters: await Promise.all(
        video.posters.map(async ({time, blob}) => ({time, type: blob.type, width: (await createImageBitmap(blob)).width})),
      ),
      audio: video.audio && (await describeSound(video.audio)),
    },
  }
}

window.encodedSizes = async (settings) =>
  (await encodeVideo(await source(), settings)).renditions.map(({blob}) => blob.size)

window.sourceFrames = async () => {
  const track = await open(await source()).getPrimaryVideoTrack()
  return (await track.computePacketStats()).packetCount
}

window.cancelEncode = async () => {
  const controller = new AbortController()
  const job = encodeVideo(await source(), {}, {signal: controller.signal, onProgress: () => controller.abort()})
  return job.then(() => 'finished', (error) => error.name)
}

const Input = createInput({audio: false})
const theme = buildTheme()
const root = createRoot(document.querySelector('main'))
window.show = (value, options) =>
  root.render(
    h(ThemeProvider, {theme}, h(ToastProvider, null, h(Input, {
      value,
      path: ['medias', {_key: 'a'}, 'video'],
      onChange: () => {},
      schemaType: {options: {renditions: [{width: 160, bitrate: 200_000}], ...options}},
    }))),
  )
window.show()
Object.assign(window, {uploads, writes, ready: true})

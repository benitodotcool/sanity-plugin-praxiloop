import type {Input} from 'mediabunny'

import {loudnessGain} from './loudness.ts'
import {bufferOf, mp4Output} from './mp4.ts'
import type {Mediabunny} from './mp4.ts'

const SAMPLE_RATE = 48_000

let fallback: Promise<void> | null = null

// Safari and Firefox lack a native AAC encoder: the WASM one loads with the first video that needs it.
async function ensureEncoder(mb: Mediabunny, numberOfChannels: number, bitrate: number) {
  const quality = new mb.Quality({bitrate})
  if (await mb.canEncodeAudio('aac', {numberOfChannels, sampleRate: SAMPLE_RATE, quality})) return
  fallback ??= import('@mediabunny/aac-encoder').then(({registerAacEncoder}) => registerAacEncoder())
  await fallback
}

/** An iPhone can record a second track that browsers cannot read, for its spatial sound: any readable one will do. */
async function readableTrack(input: Input) {
  const primary = await input.getPrimaryAudioTrack()
  if (!primary || (await primary.canDecode())) return primary
  for (const track of await input.getAudioTracks()) if (await track.canDecode()) return track
  throw new Error(`This browser cannot decode the sound (${primary.codec ?? 'unknown format'})`)
}

/** Decoded sound, resampled and cut or padded to exactly `duration` at 48 kHz, then brought to one loudness if asked. */
export async function renderAudio(
  mb: Mediabunny,
  input: Input,
  {duration, loudness, signal}: {duration: number; loudness: number | false; signal: AbortSignal},
) {
  const track = await readableTrack(input)
  if (!track) return null
  const chunks: {buffer: AudioBuffer; skip: number}[] = []
  let length = 0
  let start = 0
  for await (const {buffer, timestamp} of new mb.AudioBufferSink(track).buffers()) {
    signal.throwIfAborted()
    // Samples before 0 (encoder priming) are dropped. The first one is timed, the next are counted.
    if (chunks.length === 0) start = Math.max(0, timestamp)
    const skip = Math.min(buffer.length, Math.max(0, Math.round(-timestamp * buffer.sampleRate)))
    chunks.push({buffer, skip})
    length += buffer.length - skip
  }
  const first = chunks[0]?.buffer
  if (!first || length === 0) return null
  const channels = Math.min(2, first.numberOfChannels)
  const source = new AudioBuffer({length, numberOfChannels: first.numberOfChannels, sampleRate: first.sampleRate})
  let offset = 0
  for (const {buffer, skip} of chunks) {
    for (let c = 0; c < source.numberOfChannels; c++) {
      const data = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1))
      source.copyToChannel(data.subarray(skip), c, offset)
    }
    offset += buffer.length - skip
  }
  const context = new OfflineAudioContext(channels, Math.round(duration * SAMPLE_RATE), SAMPLE_RATE)
  const node = context.createBufferSource()
  node.buffer = source
  node.connect(context.destination)
  node.start(start)
  const rendered = await context.startRendering()
  const data = Array.from({length: channels}, (_, c) => rendered.getChannelData(c))
  // A muted clip often keeps a silent track: no file for it.
  if (data.every((channel) => channel.every((value) => Math.abs(value) < 1e-4))) return null
  if (loudness === false) return rendered
  const gain = loudnessGain(data, loudness, SAMPLE_RATE)
  for (const channel of data) for (let i = 0; i < channel.length; i++) channel[i]! *= gain
  return rendered
}

async function encodeAac(mb: Mediabunny, audio: AudioBuffer, bitrate: number): Promise<Blob> {
  const {target, output} = mp4Output(mb)
  const source = new mb.AudioBufferSource({codec: 'aac', quality: new mb.Quality({bitrate})})
  output.addAudioTrack(source)
  await output.start()
  await source.add(audio)
  await output.finalize()
  return new Blob([bufferOf(target)], {type: 'audio/mp4'})
}

/** The samples of the first channel, and the position of the first one. */
async function decodeFirstChannel(mb: Mediabunny, encoded: Blob): Promise<{data: Float32Array; start: number}> {
  const input = new mb.Input({source: new mb.BlobSource(encoded), formats: [mb.MP4]})
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) throw new Error('The encoded sound has no audio track')
    const parts: Float32Array[] = []
    let start = 0
    for await (const {buffer, timestamp} of new mb.AudioBufferSink(track).buffers()) {
      if (parts.length === 0) start = Math.round(timestamp * SAMPLE_RATE)
      parts.push(buffer.getChannelData(0).slice())
    }
    const out = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0))
    parts.reduce((offset, part) => (out.set(part, offset), offset + part.length), 0)
    return {data: out, start}
  } finally {
    input.dispose()
  }
}

const primings = new Map<string, Promise<number>>()

// AAC encoders prepend silence that MP4 hides behind an edit list. WebCodecs does not report it, while the WASM
// encoder already times it before 0: only what the timestamps leave out counts.
function encoderPriming(mb: Mediabunny, channels: number, bitrate: number) {
  const key = `${channels}:${bitrate}`
  const known = primings.get(key)
  if (known) return known
  const priming = measurePriming(mb, channels, bitrate)
  primings.set(key, priming)
  priming.catch(() => primings.delete(key))
  return priming
}

/** Encodes one click, and finds how far the decoder puts it. */
async function measurePriming(mb: Mediabunny, channels: number, bitrate: number) {
  const at = 4096
  const click = new AudioBuffer({length: 3 * at, numberOfChannels: channels, sampleRate: SAMPLE_RATE})
  for (let c = 0; c < channels; c++) click.getChannelData(c)[at] = 0.5
  const {data, start} = await decodeFirstChannel(mb, await encodeAac(mb, click, bitrate))
  let peak = 0
  for (let i = 1; i < data.length; i++) if (Math.abs(data[i]!) > Math.abs(data[peak]!)) peak = i
  return Math.max(0, start + peak - at)
}

/** Rewrites the packets behind an edit list that skips the priming and ends on `samples`, as ffmpeg does. */
async function trimAac(mb: Mediabunny, encoded: Blob, priming: number, samples: number): Promise<Blob> {
  const input = new mb.Input({source: new mb.BlobSource(encoded), formats: [mb.MP4]})
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) throw new Error('The encoded sound has no audio track')
    const decoderConfig = await track.getDecoderConfig()
    if (!decoderConfig) throw new Error('The encoded sound has no decoder configuration')
    const {target, output} = mp4Output(mb)
    const source = new mb.EncodedAudioPacketSource('aac')
    output.addAudioTrack(source)
    await output.start()
    const end = samples / SAMPLE_RATE
    let meta: EncodedAudioChunkMetadata | undefined = {decoderConfig}
    for await (const packet of new mb.EncodedPacketSink(track).packets()) {
      const timestamp = packet.timestamp - priming / SAMPLE_RATE
      // A packet starting past the end only carries the encoder's flush.
      if (timestamp >= end) break
      await source.add(packet.clone({timestamp, duration: Math.min(packet.duration, end - timestamp)}), meta)
      meta = undefined
    }
    await output.finalize()
    return new Blob([bufferOf(target)], {type: 'audio/mp4'})
  } finally {
    input.dispose()
  }
}

/** Adds silence at the end: an encoder may keep its last samples, and the cut then has nothing to cut. */
function withTail(audio: AudioBuffer) {
  const {length, numberOfChannels, sampleRate} = audio
  const longer = new AudioBuffer({length: length + 4096, numberOfChannels, sampleRate})
  for (let c = 0; c < numberOfChannels; c++) longer.copyToChannel(audio.getChannelData(c), c)
  return longer
}

/** AAC in an MP4 that plays for exactly as long as `audio`. */
export async function encodeAudio(mb: Mediabunny, audio: AudioBuffer, bitrate: number): Promise<Blob> {
  await ensureEncoder(mb, audio.numberOfChannels, bitrate)
  const priming = await encoderPriming(mb, audio.numberOfChannels, bitrate)
  return trimAac(mb, await encodeAac(mb, withTail(audio), bitrate), priming, audio.length)
}

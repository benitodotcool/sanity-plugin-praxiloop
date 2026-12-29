export type Mediabunny = typeof import('mediabunny')

export function mp4Output(mb: Mediabunny) {
  const target = new mb.BufferTarget()
  return {target, output: new mb.Output({format: new mb.Mp4OutputFormat({fastStart: 'in-memory'}), target})}
}

export function bufferOf(target: {buffer: ArrayBuffer | null}) {
  if (!target.buffer) throw new Error('The encoder produced no data')
  return target.buffer
}

/** The packets of an MP4 made here, untouched, with those of its sound beside them. */
export async function addSound(mb: Mediabunny, video: Blob, sound: Blob): Promise<Blob> {
  const inputs = [video, sound].map((blob) => new mb.Input({source: new mb.BlobSource(blob), formats: [mb.MP4]}))
  try {
    const picture = await inputs[0]!.getPrimaryVideoTrack()
    const audio = await inputs[1]!.getPrimaryAudioTrack()
    const [videoConfig, audioConfig] = [await picture?.getDecoderConfig(), await audio?.getDecoderConfig()]
    if (!picture || !audio || !videoConfig || !audioConfig) throw new Error('The encoded files have no track to join')
    const {target, output} = mp4Output(mb)
    const pictures = new mb.EncodedVideoPacketSource('avc')
    const sounds = new mb.EncodedAudioPacketSource('aac')
    output.addVideoTrack(pictures)
    output.addAudioTrack(sounds)
    await output.start()
    // Together: a track that waits for the other would hold the output back.
    await Promise.all([
      (async () => {
        for await (const packet of new mb.EncodedPacketSink(picture).packets())
          await pictures.add(packet, {decoderConfig: videoConfig})
        pictures.close()
      })(),
      (async () => {
        for await (const packet of new mb.EncodedPacketSink(audio).packets())
          await sounds.add(packet, {decoderConfig: audioConfig})
        sounds.close()
      })(),
    ])
    await output.finalize()
    return new Blob([bufferOf(target)], {type: 'video/mp4'})
  } finally {
    for (const input of inputs) input.dispose()
  }
}

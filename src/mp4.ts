export type Mediabunny = typeof import('mediabunny')

export function mp4Output(mb: Mediabunny) {
  const target = new mb.BufferTarget()
  return {target, output: new mb.Output({format: new mb.Mp4OutputFormat({fastStart: 'in-memory'}), target})}
}

export function bufferOf(target: {buffer: ArrayBuffer | null}) {
  if (!target.buffer) throw new Error('The encoder produced no data')
  return target.buffer
}

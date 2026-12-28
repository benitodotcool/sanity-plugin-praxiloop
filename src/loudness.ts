// ITU-R BS.1770 K-weighting at 48 kHz: high shelf, then high pass (b0 b1 b2, a1 a2).
const K_WEIGHTING = [
  [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
  [1, -2, 1, -1.99004745483398, 0.99007225036621],
] as const

function biquad(x: ArrayLike<number>, [b0, b1, b2, a1, a2]: readonly number[]): Float64Array {
  const y = new Float64Array(x.length)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = b0! * x[i]! + b1! * x1 + b2! * x2 - a1! * y1 - a2! * y2
    x2 = x1
    x1 = x[i]!
    y2 = y1
    y1 = v
    y[i] = v
  }
  return y
}

/** Integrated loudness in LUFS of 48 kHz channels (BS.1770-4: 400 ms blocks, 75% overlap, -70 and -10 LU gates). */
export function integratedLoudness(channels: ArrayLike<number>[], sampleRate = 48_000): number {
  const weighted = channels.map((channel) => K_WEIGHTING.reduce<ArrayLike<number>>(biquad, channel))
  const length = weighted[0]?.length ?? 0
  const block = Math.min(length, Math.round(sampleRate * 0.4))
  const hop = Math.round(sampleRate * 0.1)
  if (block === 0) return -Infinity
  const powers: number[] = []
  for (let start = 0; start + block <= length; start += hop) {
    let power = 0
    for (const channel of weighted) {
      let sum = 0
      for (let i = start; i < start + block; i++) sum += channel[i]! * channel[i]!
      power += sum / block
    }
    powers.push(power)
  }
  const lufs = (power: number) => -0.691 + 10 * Math.log10(power)
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
  const absolute = powers.filter((power) => lufs(power) > -70)
  if (absolute.length === 0) return -Infinity
  const relative = lufs(mean(absolute)) - 10
  return lufs(mean(absolute.filter((power) => lufs(power) > relative)))
}

/** Highest sample allowed after the gain, in dB. */
const PEAK_CEILING = -1.5

/** One gain to the target loudness, lowered so the highest sample stays under the ceiling. */
export function loudnessGain(channels: ArrayLike<number>[], target: number, sampleRate = 48_000): number {
  const loudness = integratedLoudness(channels, sampleRate)
  if (!Number.isFinite(loudness)) return 1
  let peak = 0
  for (const channel of channels) for (let i = 0; i < channel.length; i++) peak = Math.max(peak, Math.abs(channel[i]!))
  const decibels = Math.min(target - loudness, PEAK_CEILING - 20 * Math.log10(peak))
  return 10 ** (decibels / 20)
}

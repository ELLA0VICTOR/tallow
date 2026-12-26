// All internal prices are in USD. 0.01 cent is the minimum job price.
export const minimum = 0.0001
export const GiB = 2 ** 30
export const GB = 1e9

export type Usage = {
  cpuSeconds: number
  memoryByteSeconds: number
  hotByteSeconds: number
  requests: number
}

export function dollars(u: Usage, factor = 1) {
  const { cpuSeconds, memoryByteSeconds, hotByteSeconds, requests } = u
  for (const n of [cpuSeconds, memoryByteSeconds, hotByteSeconds, requests, factor]) {
    if (!Number.isFinite(n) || n < 0) throw new Error("Invalid resource reading")
  }
  if (factor < 1) throw new Error("Correction cannot reduce spend")
  return factor * ((cpuSeconds * 0.0385 + memoryByteSeconds / GB * 0.021875
    + hotByteSeconds / GiB * 0.000683) / 3600 + requests / 200_000)
}

export type Sample = {
  time: number // monotonic seconds
  cpuUs: number
  memory: number
  hotBytes: number
  requests: number
}

export function accumulate(total: Usage, before: Sample, after: Sample) {
  const dt = after.time - before.time
  if (!(dt > 0) || after.cpuUs < before.cpuUs || after.requests < before.requests) {
    throw new Error("Counter moved backwards")
  }
  total.cpuSeconds += (after.cpuUs - before.cpuUs) / 1e6
  total.memoryByteSeconds += Math.max(after.memory, 0.25 * GB) * dt
  total.hotByteSeconds += after.hotBytes * dt
  total.requests += after.requests - before.requests
}

export function emptyUsage(): Usage {
  return { cpuSeconds: 0, memoryByteSeconds: 0, hotByteSeconds: 0, requests: 0 }
}

export class Stopper {
  price: number
  rate = 0
  cost = 0

  constructor(price: number) {
    if (!Number.isFinite(price) || price < minimum || price > 1) throw new Error("Invalid price")
    this.price = price
  }

  shouldStop(cost: number, seconds: number) {
    if (!Number.isFinite(cost) || cost < this.cost || !Number.isFinite(seconds) || seconds <= 0) {
      throw new Error("Invalid spend interval")
    }
    this.rate = Math.max(this.rate * 0.8, (cost - this.cost) / seconds)
    this.cost = cost
    return cost + 0.4 * this.rate >= this.price
  }
}

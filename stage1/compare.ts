import { dollars, type Usage } from "../src/cost.ts"

type Report = {
  partial: boolean
  start: string
  end: string
  usage: Array<{
    sprite_ref: string
    last_recorded_at: string | null
    cpu_time_sec: number
    reserved_memory_byte_sec: number
    hot_storage_byte_sec: number
    storage_write_requests: number
  }>
}

// Request one unbucketed UTC interval for exactly the measured run.
// Preserve the raw difference even when the run qualifies for a repeat.
export function compare(own: Usage, factor: number, report: Report, repeated = false) {
  if (report.partial !== false || report.usage.length !== 1) throw new Error("Incomplete Fly data")
  const [row] = report.usage
  if (!["default/tallow-house", "tallow-house"].includes(row.sprite_ref) ||
      !row.last_recorded_at || !Number.isFinite(Date.parse(row.last_recorded_at)) ||
      !(Date.parse(report.start) < Date.parse(report.end))) {
    throw new Error("Invalid Sprite or coverage")
  }
  const fly = dollars({
    cpuSeconds: row.cpu_time_sec,
    memoryByteSeconds: row.reserved_memory_byte_sec,
    hotByteSeconds: row.hot_storage_byte_sec,
    requests: row.storage_write_requests
  })
  const measured = dollars(own, factor)
  if (measured <= 0 || fly <= 0) throw new Error("Empty usage")
  const difference = Math.abs(measured - fly) / fly
  const action = difference <= 0.1 + Number.EPSILON ? "pass"
    : !repeated && difference <= 0.25 + Number.EPSILON ? "repeat" : "fail"
  return { measured, fly, difference, action, factor,
    nextFactor: Math.max(1, factor, fly / dollars(own)), coversUntil: row.last_recorded_at }
}

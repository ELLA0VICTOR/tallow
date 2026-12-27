import { execFileSync } from "node:child_process"
import { homedir } from "node:os"
import { join } from "node:path"

export type Limit = {
  amount_cents: number
  reached: boolean
  month_spend_cents: number | null
  reached_at: string | null
  spend_estimated_at: string | null
}

export function verify(response: unknown, sprite: string, cents: number): Limit {
  const data = response as { sprite?: string, spend_limit?: Limit } | null
  const limit = data?.spend_limit
  if (!Number.isSafeInteger(cents) || cents <= 0 || data?.sprite !== sprite ||
      limit?.amount_cents !== cents || limit.reached !== false ||
      (limit.month_spend_cents !== null &&
       (!Number.isSafeInteger(limit.month_spend_cents) ||
        limit.month_spend_cents < 0 || limit.month_spend_cents >= cents))) {
    throw new Error("Missing, incorrect or exhausted Fly.io spend limit")
  }
  return limit
}

export function readLimit(org: string, sprite: string, cents: number) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(org) || !/^[a-z0-9][a-z0-9-]*$/.test(sprite) ||
      process.env.SPRITE_TOKEN || process.env.FLY_API_TOKEN || process.env.FLY_ACCESS_TOKEN) {
    throw new Error("Use the saved Fly login and an explicit organization and Sprite")
  }
  const exe = process.platform === "win32" ? join(homedir(), ".fly", "bin", "flyctl.exe") : "flyctl"
  let data: unknown
  try {
    const raw = execFileSync(exe, ["sprites", "spend-limit", sprite, "-o", org, "--json"],
      { encoding: "utf8", timeout: 90_000, windowsHide: true, stdio: ["ignore","pipe","ignore"] })
    data = JSON.parse(raw)
  } catch {
    throw new Error("Fly limit readback failed. No Sprite work authorized.")
  }
  return verify(data, sprite, cents)
}

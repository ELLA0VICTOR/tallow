// Fixed, bounded rehearsal inputs. Each price is in USD.
export type Trial = {
  kind: string
  price: number
  argv: string[]
  expected: "done" | "stopped"
}

function trial(kind: string, ...argv: string[]): Trial {
  return { kind, argv, expected: "done", price: 0.0005 }
}

const spin = "while :; do :; done"
const runaway = [
  ["single", "/bin/sh", "-c", spin],
  ["several", "/bin/sh", "-c", `(${spin}) & (${spin}) & ${spin}`],
  ["memory", "/usr/bin/python3", "-c",
    "a=[]\nwhile True:\n if len(a)<320: a.append(bytearray(1024**2))\n sum(a[-1])"],
  ["detached", "/bin/sh", "-c", `setsid /bin/sh -c '${spin}' & ${spin}`]
]

export const trials: Trial[] = [
  trial("sleep-short", "/bin/sleep", "1"),
  trial("sleep-long", "/bin/sleep", "3"),
  ...[1, 2, 3].map(s => trial("cpu-" + s, "/usr/bin/python3", "-c",
    `import time\nend=time.monotonic()+${s}\nwhile time.monotonic()<end: pass`)),
  ...[32, 128].map(m => trial("memory-" + m, "/usr/bin/python3", "-c",
    `import time\na=bytearray(${m}*1024**2)\ntime.sleep(2)`)),
  ...[1, 8].map(m => trial("disk-" + m, "/usr/bin/dd", "if=/dev/zero", "of=out.bin",
    "bs=1M", "count=" + m, "conv=fsync")),
  trial("clip", "/opt/tallow/bin/ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i",
    "testsrc2=size=360x640:rate=24", "-t", "3", "-threads", "1", "-c:v", "mpeg4", "clip.mp4"),
  ...Array.from({ length: 5 }, () => runaway.map(([kind, ...argv]): Trial => ({
    kind, argv, price: 0.0001, expected: "stopped"
  }))).flat()
]

// Repeat the same ten bounded inputs in both Stage 2 windows. Extend CPU
// work to span multiple Fly samples, keeping the original price ceilings.
export const mixed = trials.slice(0, 10).map(t => {
  if (!t.kind.startsWith("cpu-")) return t
  const seconds = Number(t.kind.slice(4)) * 8
  return trial("cpu-" + seconds, "/usr/bin/python3", "-c",
    `import time\nend=time.monotonic()+${seconds}\nwhile time.monotonic()<end: pass`)
})

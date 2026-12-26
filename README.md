# Tallow

A prepaid assistant that prices a to-do list before starting work. The goal is a one-dollar lifetime computer budget.

This repository contains the Stage 1 rehearsal. The site, connectors and night list come later.

## December 26 rehearsal

Fly stopped the test Sprite after 329.116 seconds. The 1¢ limit read back as reached and the file checksum matched after the limit rose to 4¢. The usage detail was partial and implies about 1.072¢ before restart. The test Sprite was deleted. Only the cold, private house remains.

| Run | Tallow estimate | Fly counters at spec rates | Absolute difference | Runaways stopped under 0.01¢ |
| --- | ---: | ---: | ---: | ---: |
| Initial | 0.28196¢ | 0.34703¢ | 18.75% | 20/20 |
| Corrected | 0.28232¢ | 0.26119¢ | 8.09% | 20/20 |

The first run underestimated memory and storage requests. Section 10 allows one repeat in this range. The second run used the first Fly total divided by the first local total, a factor of 1.2307726892267734. Each comparison used a complete report fetched after ten minutes. The second run overestimated cost. Calibration on these jobs does not guarantee the same accuracy on other workloads.

Both runs finished ten small jobs. No worker remained. The month-to-date Sprites data through 20:33 UTC implied about 2.09¢ at the spec rates. Fly flagged this broader query as partial. The delayed billing report still showed zero usage and a zero bill.

## Check the rehearsal offline

Use Node 22.24 or newer. Install the development dependencies with `npm ci --ignore-scripts`. The following checks run locally and never contact Fly.io.

```sh
npm run check
npm test
node --experimental-strip-types stage1/verify.ts evidence/house-1.json
node --experimental-strip-types stage1/verify.ts evidence/house-2.json evidence/fly-2.json --repeat
```

Each replay checks the 10 small jobs and the four kinds of runaway programs against the job definitions. It recalculates costs from counters, checks prices, and rejects leftover processes. The JSON files use dollars. The report shows cents.

On Windows with Ubuntu in WSL, `wsl.exe -d Ubuntu-24.04 -u root --exec bash tests/linux-smoke.sh` also tests the Linux worker, detached children, recovery and SQLite carryover. The test uses a temporary worker identity in a private mount namespace.

## How the rehearsal works

The Windows controller checks the Fly.io limit before any upload or execution. The throwaway Sprite and house were created cold with `--no-start`. The house has private URL access. Its December limit is 100¢. Fly checks periodically and can exceed a limit. The monthly limit resets in UTC, so it cannot enforce a lifetime budget on its own.

The supervisor samples CPU and memory each second. On this image, the default cgroup mount shows only system services. A private mount exposes the actual workload. Each job runs under the unprivileged worker account in its own child cgroup. The supervisor checks it every 60 ms and allows 400 ms for stopping. It kills the entire cgroup even on normal exit and verifies that it is empty. SQLite records the running meter at job boundaries and every five seconds during longer jobs. Recovery charges an interrupted job its full price.

The disk and storage request components are estimates. The guest sees local files and SQLite writes. Fly bills storage operations performed outside the guest. The independent usage query runs on Windows using a short-lived token restricted to `usage.read`. The comparison covers the exact job interval. The account check also includes setup, the throwaway and idle time.

The dollar is intended to cover Fly.io CPU, memory and storage from the monthly free allowance. AI inference is separate. No AI connector was used in this rehearsal.

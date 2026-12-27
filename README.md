# Tallow

A prepaid assistant that prices a to-do list before starting work. The goal is a one-dollar lifetime computer budget.

Stage 2 passed its connector tests. Stage 3 is paused. In the first large meter test, LIVE counted 1.385378¢ and Fly measured 1.480242¢. That undercount stopped testing. No site or night list has been deployed.

## Meter check

[See the component costs](evidence/part-a.md). LIVE uses separate CPU, memory, disk and request estimates. The Windows controller retrieves complete usage reports with a short-lived read-only token. Each job and every gap has its own query. The receipt chain adds a settlement for each estimate and includes time awake as one line. The latest entry per ID determines the charge.

To verify offline, run `node --experimental-strip-types stage3/replay.ts evidence/part-a-1.json`. The command checks the recorded meter, Fly reports and receipt hashes, then exits with status 1 because the meter was low. Do not enable jobs with these rates.

## Stage 2 access

Fly's connector form uses a prefix. We combine it with a role label, then check
that the authorized list contains exactly one Sprite. House uses `tallow-house`
and `tallow:house`. Porch uses `tallow-porch` and `tallow:porch`. Never reuse a
role label on a second matching Sprite. The OpenRouter connector uses a personal
API key entered into Fly's browser form. Do not use a managed connection.

The Fly catalog did not offer Codex. The house used the installed Codex app
server and a ChatGPT device approval (section 7, fallback 2). The test used
ephemeral auth, a temporary memory-backed home and an isolated account. It
checked for an unexpected auth file before exiting. The login ended with the
test and future use needs a fresh approval. A missing gateway connector cannot
prove that a cross-Sprite call was refused.

On each start, run `stage2/isolate.sh` as root before launching a worker. The
kernel rules deny routed IPv4 and IPv6 for the worker UID and can disappear on
a cold start. The launcher also creates a fresh network namespace for each
job before dropping privileges. The separate `tallow-broker` user can reach
the gateway. Run `stage2/worker-check.ts` with the gateway IP as the worker
both inside and outside the private namespace. Check that the broker gets
HTTP 200 from the connector catalog in the same session.

The first Stage 2 mixed run completed all ten inputs. After ten minutes the
complete Fly report showed 0.12254¢ at the spec rates. Tallow counted 0.11265¢
with the previous factor, 8.07% low. Run two used 1.3388208136677167 and came in 1.10% low. The repeat at 1.38 was 15.41% high and failed the 10% gate.
Replay the original comparison locally with
`node --experimental-strip-types stage1/verify.ts evidence/mixed-1.json evidence/mixed-fly-1.json --mixed`.

For the next two comparisons use the same command with both file suffixes
changed to 2 or 3. The third replay exits with a failure by design. Fly
reported 99.188, 104.056 and 74.852 storage writes across these equal
workloads. Our proxy counted 52, 53 and 52. The old whole-cost multiplier
is kept only to replay earlier results.

The rehearsal uses the Windows controller for delayed retries. The porch
sends a small page excerpt or CSV headers and verifies the result in code.
The Workers AI connector must be confined to the four model routes and
to the free account. The daily counters include failed attempts. They
reserve neuron capacity before sending, retaining it if metering is missing.
The door owns the five-minute wait and the fourth call is reserved for
one retry. The queue holds sample IDs and costs, never credentials.

Gemma passed 10/10 with an estimated 12.24 neurons total. GPT-OSS was
second by neuron use. The first test parser missed Cloudflare's choices
field and had a sentence splitting bug. Both were fixed before ranking.
Blocking Workers AI sent a CSV request to Prime Intellect. The earlier
OpenRouter-only run hit rate limits and returned the busy message.
See `evidence/connectors.json` for the checks, limits and token counts.

The house broker accepts a single action name on a pipe. The trusted caller
chooses the payload and action before launch. The worker cannot choose a
URL. The live check used Pinecone recall and refused an arbitrary HTTP action.
Box's test folder is named `Tallow test`. The upload was 28 bytes and the
download matched exactly. No draft PR was sent.

## December 26 rehearsal

Fly stopped the test Sprite after 329.116 seconds. The 1¢ limit read back as reached and the file checksum matched after the limit rose to 4¢. The usage detail was partial and implies about 1.072¢ before restart. The test Sprite was deleted. Only the cold, private house remained at the end of Stage 1.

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

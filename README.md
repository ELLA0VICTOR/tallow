# Tallow

A prepaid assistant that prices a to-do list before starting work. Its computer has a one-dollar lifetime budget.

## Stage 3 rehearsal

The core runs on the private house Sprite. [The results](evidence/stage3.md) cover synthetic video, a web install, 300 orders, both power cuts, 60 runaway programs and a [five-job night list](evidence/settlement.json). The initial trial missed one price. The corrected repeat stopped all 60 in time. Real jobs, a public site and deployment are later stages.

The house estimates four costs separately. It holds the full price in SQLite before dispatch and samples in private memory. A worker runs under its own UID, network namespace and cgroup. The supervisor kills the whole group and checks that it emptied. An interrupted job costs its full hold.

Only the Windows controller reads Fly usage. It requires complete reports for each job, each gap and the whole run. The latest record per ID replaces the provisional charge. Costs beyond the price appear as “my miscount”. Time between jobs appears as “being awake”. Both reduce the computer budget. Estimates on the two large trials were 19.90% and 20.49% high, outside the target but within the continuation rule.

### Verify offline

Use Node 22.24 or later. After installing dependencies with `npm ci --ignore-scripts`, the checks below run without credentials or network.

```sh
npm run check
npm test
node --experimental-strip-types stage3/replay.ts evidence/part-a-video1.json
node --experimental-strip-types stage3/replay.ts evidence/part-a-web1.json
node --experimental-strip-types stage3/replay.ts evidence/part-a-small2.json
node --experimental-strip-types stage3/replay.ts evidence/part-a-large2.json
node --experimental-strip-types stage3/replay.ts evidence/part-a-night1.json
```

The names beginning with `part-a-` share the Windows settlement format. Run amounts use dollars. The house ledger uses billionths of a dollar. The [first undercount](evidence/part-a.md) and `small1` intentionally fail individual replay. The tests verify that those failures remain visible.

`stage3/settle.ts` accepts a run and a destination on Windows. Use `--estimate-only` before the delayed reports arrive. `stage3/adjust.ts` checks the receipts and makes a data-only adjustment batch for the house. Use each batch once. On the house, the locked launcher is `stage1/house.sh core`. Apply the network rules before every worker launch, including after cold starts. See [the spec](TALLOW-SPEC.md) for operating limits.

## Stage 2 access

Fly's connector form uses a prefix. We combine it with a role label, then check
that the authorized list contains exactly one Sprite. House uses `tallow-house`
and `tallow:house`. Porch uses `tallow-porch` and `tallow:porch`. Never reuse a
role label on a second matching Sprite. The OpenRouter connector uses a personal
API key entered into Fly's browser form. Do not use a managed connection.

The Fly catalog did not offer Codex. Stage 2's temporary session ended. Stage 3 uses one ChatGPT device approval under the house broker account. Keep its home private, never copy the credential, and remove the session at final shutdown as specified in section 7.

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

For the other two historical comparisons use the same command with both file suffixes
changed to 2 or 3. The third replay exits with a failure by design. Fly
reported 99.188, 104.056 and 74.852 storage writes across these equal
workloads. Our proxy counted 52, 53 and 52. The old whole-cost multiplier
is kept only to replay earlier results.

The rehearsal uses the Windows controller for delayed retries. The porch
sends a bounded page or CSV headers and verifies the result in code.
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

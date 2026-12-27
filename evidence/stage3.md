# Stage 3 rehearsal, December 27

All amounts here are cents. The run and usage files store dollars. The bank stores billionths of a dollar, rounding individual costs up. The two judged meter trials are Video and Web. The other rows show the prior failure, calibration and core tests. The core tests judge the ceiling on each job separately from the time awake between jobs.

| Run | Source | Processor | Memory | Hot disk | Requests | Total |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Original](part-a-1.json) | LIVE | 1.045722 | 0.186522 | 0.003528 | 0.149605 | 1.385378 |
| [Original](part-a-1-fly.json) | SETTLED | 1.035793 | 0.181320 | 0.001608 | 0.261522 | 1.480242 |
| [Calibration](part-a-learn.json) | LIVE | 0.345048 | 0.080962 | 0.001590 | 0.016492 | 0.444091 |
| [Calibration](part-a-learn-fly.json) | SETTLED | 0.343344 | 0.079543 | 0.000694 | 0.063004 | 0.486586 |
| [Video](part-a-video1.json) | LIVE | 1.046464 | 0.201633 | 0.004503 | 0.268211 | 1.520811 |
| [Video](part-a-video1-fly.json) | SETTLED | 1.031666 | 0.191515 | 0.002509 | 0.042688 | 1.268378 |
| [Web](part-a-web1.json) | LIVE | 1.040637 | 0.158295 | 0.004475 | 0.266613 | 1.470020 |
| [Web](part-a-web1-fly.json) | SETTLED | 1.031683 | 0.146374 | 0.002548 | 0.039454 | 1.220060 |
| [Night](part-a-night1.json) | LIVE | 0.004062 | 0.003994 | 0.000118 | 0.138051 | 0.146225 |
| [Night](part-a-night1-fly.json) | SETTLED | 0.004312 | 0.004163 | 0.000067 | 0.015434 | 0.023977 |
| [Small, first](part-a-small1.json) | LIVE | 0.220837 | 0.052057 | 0.001376 | 0.891897 | 1.166166 |
| [Small, first](part-a-small1-fly.json) | SETTLED | 0.220461 | 0.052803 | 0.000796 | 0.148352 | 0.422412 |
| [Large, first](part-a-large1.json) | LIVE | 0.782785 | 0.167862 | 0.004285 | 0.256209 | 1.211141 |
| [Large, first](part-a-large1-fly.json) | SETTLED | 0.775486 | 0.165655 | 0.002525 | 0.046370 | 0.990037 |
| [Small, retest](part-a-small2.json) | LIVE | 0.025087 | 0.009148 | 0.000271 | 0.888858 | 0.923364 |
| [Small, retest](part-a-small2-fly.json) | SETTLED | 0.025893 | 0.009015 | 0.000159 | 0.088659 | 0.123726 |
| [Large, retest](part-a-large2.json) | LIVE | 0.783098 | 0.167881 | 0.004285 | 0.256173 | 1.211436 |
| [Large, retest](part-a-large2-fly.json) | SETTLED | 0.776658 | 0.151873 | 0.002526 | 0.052051 | 0.983108 |

The [original measurement](part-a.md) included repeated video renders, memory work, files and a 40-second pause. The [old meter log](saves.csv) pairs the SQLite timestamps with Fly's one-second write counts. Of 127 events, 116 were saves. All 116 coincided with a write in that second or the next. The 550 whole-second buckets overlapping the measurement contained 531 writes, of which 519 fell in those windows. The provider prorates partial seconds, so the exact interval has 523.043 writes. The 40 buckets beginning at 16:12:16 had 37 writes while the worker slept. Another 32 occurred from 16:12:58 to 16:13:40 after the run ended.

The [new video trace](video-writes.csv) has one write in the 39 whole seconds from 16:51:07 through 16:51:45 during the wait. The whole run used 85.376 writes, down 83.68%. Saves were a major contributor. Scratch space and job boundaries also changed. This comparison cannot assign all savings to the meter alone. Background writes can fall outside a job window.

Both fresh trials cleared one cent. LIVE was 19.90% high on video and 20.49% high on the web project. Both missed the 15% target and stayed within the explicit 25% continuation rule. The maximum-of-three estimate overstates requests on long CPU-heavy jobs. The disk counter covers the whole device. It can jump faster than a single job writes data.

## Spending checks

The [first small batch](part-a-small1.json) includes the original failure. The fifth job's disk counter reached 680 KiB. Estimated cost rose to 0.021266¢ against 0.020000¢. All 60 programs were stopped and 59 stayed at or below price. That job settled under price. For the repeat the supervisor also considers a 680 KiB burst when deciding when to stop. This reserve never becomes a charge. The correction leaves little working time on tiny budgets.

The corrected small group used 0.074198¢ before the price cap against 1.12¢. The four larger jobs settled individually at 0.239747¢, 0.255474¢, 0.231879¢ and 0.251072¢. The order is single process, multiple processes, growing memory and detached children. The largest LIVE cost was 0.299345¢. All 60 stopped, leaving zero workers. The stop margin is empirical. A larger device burst could still overrun an estimate. The receipt cap applies independently.

The [money evidence](money.json) covers 300 outstanding orders sent to 12 concurrent SQLite writers behind one release gate. The test used a 0.60¢ limit, 20 accepted reservations and 280 refusals. Both interrupted jobs had a synced 0.30¢ hold and became lost with the full price charged. The application clock was moved one day in either direction. The host clock was left alone.

The [settlement record](settlement.json) preserves the agreement, provisional and final morning receipts and the five bank reconciliations. The night rehearsal used four two-second pauses in the running process and charged them as awake time. All three completed files were rechecked after a cold start. No settled job exceeded its price, so the actual “my miscount” lines totaled zero. An injected overrun in the bank tests exercises the nonzero case. The largest absolute difference after bank rounding was under 0.000003¢. The independent full-interval checks cover the specified run windows. Setup, log scans and time outside the rehearsal windows are included separately in the account reading.

## Codex isolation

The worker's attempt to open the private file failed. The worker had no session of its own, could not assume the broker identity and could not use the broker's home. An active signed-in Codex process was present when the worker tested access to its environment and scanned readable command lines. The broad pattern audit returned a warning. A follow-up comparison confirmed that all 60 plugin asset matches were byte-identical to their committed versions and a Node compilation cache contained a private-key header with no key body. An in-memory comparison against the active session found no duplicate in the scanned files, processes or journal. These checks cover the examined paths and available logs. The broad scanner deliberately continues to flag patterns for review.

The house was confirmed cold at 17:36:49 UTC and again before wake-up, 7,229 seconds later. A fresh Codex process under the broker identity used the same device-approved account and returned 42 to 17 + 25. It needed no interaction. Both Sprites were then cold-stopped or confirmed cold.

## Full pages

[The quote evidence](pages.json) retains the public URLs, word counts, content hashes, matching positions, quote lengths and hashes. Source text stays out of Git. All 15 quotes matched the normalized page text exactly. The five Gemma calls used an estimated 97.09188 neurons based on reported token counts at the [Cloudflare rates](https://developers.cloudflare.com/workers-ai/platform/pricing/). The average of 19.418376 permits about 309 jobs before reservations, retries or visitor limits. The product limit remains 40 a day and three per visitor.

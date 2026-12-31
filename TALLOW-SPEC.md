# Tallow: full build spec for Codex

Entry for Fly.io Hack-mas 2026. This file is the only source of truth. Facts marked CHECK were read in documentation, not tried: test them before building on them.

## 1. What it is

**One line:** Tallow is a prepaid assistant. Give it your to-do list at night, it prices every job, does the work on its own computer, and cannot spend more than one dollar in its whole life.

**The story a judge should repeat:** "I gave an AI one dollar and a to-do list. By morning the list was done, with a receipt."

**Why it is needed.** AI agents are postpaid: you give work and see the bill later. A person on Fly.io's forum reported a Sprites bill of over 200 dollars, mostly for memory. Tallow is prepaid: price first, hard ceiling per job, hard ceiling for life.

**Why not just ChatGPT or Codex?** They can do several of these jobs one at a time. Tallow takes the whole list, tells the price of each job before starting, stops at that price, and hands back finished files with a check that plain code ran. Say this on the page. Never claim they cannot do these jobs.

**What the dollar covers, said openly on the page, in the README and in the post:** "Tallow's dollar pays for its computer: processor, memory and disk on Fly.io. It is one dollar set aside from Victor's free five-dollar monthly allowance. The AI thinking for Victor's jobs runs on his own ChatGPT plan and is not counted. Visitors use Cloudflare Workers AI on Workers Free, with free OpenRouter models as backup." Never call it Fly.io's welcome credit.

## 2. Rules that are never broken

1. **The card is never charged.** The Fly.io account is on the Free plan with a card. Free use is 5 dollars a month. Past that the account moves to the paid plan and the WHOLE month is billed from the first cent. So the total of everything on the account stays far below 5 dollars.
2. **No Sprite does any work before its Fly.io spend limit is set and read back.** Limits in section 4.
3. Create nothing else on Fly.io: no Machines, volumes, Postgres, extra Sprites or paid add-ons. Never change the plan, buy credit, or touch the card.
4. No secret on a Sprite, in the repo, in logs or on the page. Keys live in Sprites connectors or in Vercel settings. The sole permitted sign-in exception is the house-only Codex identity in section 7. Never print them.
5. Visitors never reach Victor's ChatGPT plan, Box, GitHub, Pinecone or files. OpenAI's terms do not let an account be made available to other people.
6. Plain code decides every price, limit, start and stop. The AI never does.
7. Never write Victor's email address, billing details or card digits anywhere.
8. Every number shown is measured. Anything estimated or made up says so next to it.
9. Sign-ins, accepting terms, new accounts, connector approvals, the public post and the entry form are Victor's. Stop and ask at each. Making the GitHub repo public also needs his yes.
10. Tallow is a candle, not a person. It "burns low" and "goes out". No jokes about suicide, begging or pain.

## 3. The parts

```
visitor / Victor
      |
   the door        Vercel (free plan): page, prices, queue, rate limits, saved results
      |
      +-- tallow-porch   Sprite: visitors' small jobs. Connectors: Workers AI, OpenRouter and a separate Deepgram key
      +-- tallow-house   Sprite: Victor's jobs. Connectors: GitHub, Box, Deepgram, Pinecone. Codex runs locally.
```

- **The door** is Next.js (App Router, TypeScript) on Vercel. It holds the public link, so the page still works when Tallow is asleep or has gone out. Storage: Upstash Redis from the Vercel Marketplace (state, counters, queue) and Vercel Blob (finished files), both on their free plans.
- **tallow-porch** and **tallow-house** are two separate Sprites 2 computers. A connector is granted to a Sprite, not to a program, so separation has to be by Sprite. If a visitor breaks the porch, there is nothing of Victor's on it.
- Sprite code uses Node 22.24.0, TypeScript and SQLite through `node:sqlite` or better-sqlite3. Python 3 is allowed for documents and spreadsheets. In Stage 1 we installed Node 22.24.0 and ffmpeg under `/opt/tallow/bin` on the house. Its base image came with Node 26 and no ffmpeg.
- The porch has a Deepgram speech connection scoped to its own name prefix and label. Its requests opt out of model improvement. On December 29 the console showed $200 credit and no payment method. Recheck before opening to visitors. The porch uses a Custom API connector named `workersai` for Cloudflare Workers AI. Its base is the one account's `/client/v4/accounts/{account_id}/ai` at api.cloudflare.com. Fly adds Bearer authentication. Keep only Workers AI Read and Edit, expiry January 15, 2027. No Workers, DNS, billing or storage permissions. Require Workers Free and zero prepaid AI Gateway credit. Fly saved four exact model paths on December 27. Set those restrictions using the connector access policy and verify them by reading it back. The form did not expose path filters. No generic Workers management access. OpenRouter must use Victor's own key in Fly's API key form. Never enable managed billing.
- Neither Sprite has a public URL that anyone can wake. The door calls the porch with a scoped Fly token that may only use the porch's service (CHECK `services` and `service.proxy` in the scoped tokens docs). If that cannot be made to work, use a public porch URL that rejects unsigned requests, and rely on the porch's own Fly limit.
- The house sends a completion notice with the list and step. The door trusts only the signed private read that follows. The porch streams results in response to the signed job request.

## 4. Money

### 4.1 Limits set on Fly.io

A Sprite spend limit is per calendar month in UTC, at list price before credits. Fly.io checks it about every 5 minutes, so a Sprite can go a few cents past. At the limit the Sprite cold stops: programs end, files stay, and it starts again only if an admin raises the limit or a new month begins. Cold storage and outgoing traffic are not counted in it.

| When | tallow-house | tallow-porch | Total |
|---|---|---|---|
| Rehearsal, until Dec 31 | 100 cents | 50 cents | 1.50 dollars |
| Real life, from Jan 1 00:00 UTC (01:00 Lagos) | 40 cents | 55 cents | 95 cents |

- The monthly reset is used on purpose. Rehearsal spending belongs to December. The counter returns to zero on Jan 1, which is when Tallow's real dollar starts. The ledger never resets again, including on Feb 1.
- On Dec 31 after the last test and before 21:00 Lagos, verify both are below the new limits. Stop if either exceeds its new limit. Set the limits and verify both.
- Commands (flyctl 0.5.34 or later): `fly sprites spend-limit set tallow-house 0.40`, `fly sprites spend-limit set tallow-porch 0.55`, `fly sprites spend-limit NAME`.
- Limits work on Sprites 2 only. If the account is still on Sprites 1, find where an admin switches it on and give Victor that one click. If it cannot be switched on, STOP: without the limit this project does not run.
- The $1 spend alert already on the account only sends email. It stops nothing. Leave it.

### 4.2 Tallow's own limit

- Life starts at 100.00 cents. Tallow's own code stops accepting jobs when 10 cents are left. Those last 10 cents cover counting delay, cold storage, a last diary page and the goodbye.
- Code ceilings: house 37 cents, porch 53 cents. Reserve 8 cents of the house ceiling and accept at most 29 cents of private jobs. Both sit under the Fly.io limits, so normally the code stops first and Fly.io is the wall behind it.
- Life left equals 100 cents minus the sum across both Sprites. Charge each interval once. Use LIVE until SETTLED replaces it, then return the difference. Keep outstanding holds unavailable for new orders.
- When life ends, stop Codex, log out and remove any remaining Tallow Codex credentials and temporary home. Check the house and porch for leftover sign-ins. Then write `out` to state on the door, stop calling the Sprites and delete their automations, so nothing wakes them on Feb 1.

### 4.3 LIVE, the meter for pricing, holds and stops

A Fly.io staff answer says memory is billed from the cgroup's `memory.current`, sampled about every 15 seconds, file cache included, in GB of 10^9, with a floor of 0.25 GB. CPU is billed on CPU time used.

```
cost_dollars = cpu_seconds * 0.0385/3600
             + sum over time of max(memory_current_bytes/1e9, 0.25) * 0.021875/3600
             + hot disk (0.000683 per GiB hour) + storage requests (about 200,000 per dollar)
```

- Read the workload's `cpu.stat` (`usage_usec`) and `memory.current` once a second while awake. On the Stage 1 image, `/sys/fs/cgroup` shows only `/sprite-system`. The supervisor mounts cgroup v2 in a private mount namespace and reads `<mount>/sprite-workload/cpu.stat` and `<mount>/sprite-workload/memory.current`. Job counters come from each worker child cgroup. Check membership against `/proc/self/cgroup` and fail closed if the workload cannot be measured. Do not use `free` or `/proc/meminfo`.
- Storage requests are estimates only inside the Sprite. Stage 1 counted SQLite flushes and output files. Fly's usage API reports storage writes separately. Hot disk usage inside the guest is also an estimate.
- Sample in supervisor memory. Commit the full hold using SQLite WAL and synchronous FULL before launch. Persist job start and end, save at most once per minute while idle and save before sleep. Charge interrupted work at the full price and lost idle time at the idle rate using elapsed monotonic time. Reserve a full minute if the prior boot clock is unavailable.
- After a heavy job, release file cache if the kernel allows it (`memory.reclaim`), since held cache costs money. Measure whether it helps.
- Retain the old rates only for replay. Allow an extra 1.2% CPU and 210 MB of memory each second. Leave hot disk unchanged. Estimate storage writes at the largest observed rate per local event, per awake second and per MB written on nbd0. Use the largest prediction plus 20% and record the frozen profile for each trial.
- Judge video and an offline web install separately at 1¢ or more each. Target 0–15% above SETTLED. Record 15–25% over as safe. Outside this range adjust only the affected component and retest that kind of work for up to three rounds. If still below, add the largest shortfall plus ten percentage points and mark failure. Preserve every run and finish the other rehearsals.

**Original December 27 test.** The 548.73-second run recorded 1.385378¢ LIVE and 1.480242¢ SETTLED, 6.41% low. Of 127 local events, 116 were actual SQLite saves. [One-second buckets](evidence/saves.csv) show writes in the same second or the next after every save, including the 40-second wait. Writes continued after the last job. Preserve the [earlier comparison](evidence/part-a.md).

**December 27 calibration.** [Both arms](evidence/part-a-learn-fly.json) ran a synthetic clip, memory task, project install, tests and pause. Disk scratch caused 25.227 MB of disk writes, 72.092 storage writes and 0.245890¢. Memory scratch used 0.889 MB, 41.537 storage writes and 0.232485¢. Use a private directory on /dev/shm for scratch and put finished files on durable storage. The byte ratio was about 28× and the request ratio only 1.74×.

**Results.** Video recorded 1.520811¢ LIVE against 1.268378¢ SETTLED. The web project recorded 1.470020¢ against 1.220060¢. Both missed the 15% target and satisfied the 25% continuation rule. [Video writes](evidence/video-writes.csv) fell from 523.043 to 85.376 for comparable work. Five-second checkpoints drove much of the earlier cost. Background uploads also followed project files, job boundaries and cold stops. Keep the largest forecast. Expect a substantial overestimate for very short jobs.

### 4.4 SETTLED, Fly.io's count

- Run `stage3/settle.ts` on Windows. Later the door will do this. Verify the short-lived token has only `usage.read`. Request `GET https://api.sprites.dev/v1/usage/{sprite}?start=...&end=...` for the exact UTC boundaries. Omit interval for a single aggregate. Wait for the reporting lag and require `partial: false`, the right Sprite and matching timestamps.
- Use CPU seconds, reserved memory byte-seconds and hot storage byte-seconds at the rates above. Keep reads, writes and deletes in the evidence. Use the [published write and list rate](https://fly.io/blog/a-penny-for-your-bots/) on the write counter. Do not apply the LIVE allowances. Stage 4 uses the job's own Sprite name. An estimated receipt and its original events stay intact. The final view reads the settled revisions with the same job ID.
- Query every gap separately and sum as "being awake". Append revisions from "estimated" to "from Fly.io's count" with the previous line's SHA-256 hash. Count only the latest revision per ID. Charge the smaller of the agreed price and actual cost. Put excess on "my miscount" and deduct it from Tallow's life. The three amounts must match an independent query for the entire run to 0.01¢. Lost jobs keep the full held price.
- Show both numbers with their times: "Tallow's count, now" and "Fly.io's count, 6 minutes ago".
- `fly sprites spend-limit NAME` also gives the month's spend in whole cents. Use it in the first test and for the final screenshot.

### 4.5 Price before work

- `price(jobType, features)` is plain code. Features are counted, not guessed: pages, file size, minutes of sound, number of files, repo size.
- Take past runs of that type, use the 90th percentile cost per unit plus the fixed part, add 30 percent, round up to 0.01 cent. With fewer than 5 past runs, use the starting table and label it "first guess".
- **The price is a ceiling.** Before starting, reserve the full price in one SQLite transaction (`BEGIN IMMEDIATE`). Refuse if spent + reserved + price is over the limit. At the end, record the real cost and give back the rest.
- If a job reaches its price it is stopped. Tallow hands over whatever is finished and says plainly what is missing. It may quote the rest as a new job. It never continues by itself.
- Show the price in cents and as a share of life: "0.40 cents. That is 0.4% of me."
- "Not worth it" is allowed: if a much cheaper way exists (a smaller file, fewer pages, something it already read), plain code offers it with its price.

### 4.6 Stopping a job

One job at a time per Sprite. Each job runs as an unprivileged user `worker` in its own cgroup.

```
every 50 to 100 ms while a job runs:
  cost  = measured cost of this job so far
  rate  = max(rate * 0.8, change in cost / change in time)
  if cost + rate * 0.4 seconds >= price: kill everything the job owns, wait, record "stopped at the price"
```

The early margin matters. During the first house test, a 680 KiB disk burst pushed one job to 0.021266¢ against 0.020000¢. Also stop if the forecast with a minimum of 680 KiB reaches the ceiling. This is only an early-stop decision. Keep the measured cost on the receipt. The repeat stopped 60 of 60 under their LIVE ceilings. Small jobs can stop well before the price. An even larger burst is possible, so always enforce the receipt cap independently.

**Killing the process group is not enough.** In the prototype a program that started its own session escaped and kept running, unpaid. Kill by cgroup (`cgroup.kill`) or kill every process owned by `worker`, repeat until none is left, and do it after jobs that end normally too. Measure by the same boundary, and do not count dead leftovers of earlier jobs. Minimum price 0.01 cent. On restart, any job still marked open is charged its full price and marked "lost in a power cut", so a crash can never give money back.

## 5. The jobs

Five jobs that finish every time beat twenty that mostly do. Each ends in a file or a link Victor can open. Each has a check in plain code. A failed check is shown as failed.

### 5.1 Fix a bug and prove it (GitHub, Codex)
- Stage 4 approval covers only ELLA0VICTOR/trove at a1b50e14cca005e85dd7bb9869df563d3ca808a5. Prepare an offline checkout of this revision and its locked dependencies. Draft targets must be tallow-review. The five approved branches are tallow/trove-1 through tallow/trove-5. Replays recheck the patch and the existing draft.
- **In:** a repo of Victor's and an issue number or one sentence.
- **Does:** clones, writes a test that shows the bug, fixes the code, runs the whole test suite, opens a DRAFT pull request.
- **Check:** the new test fails on the old code and passes on the new code, and no test that passed before fails now. Both outputs go in the pull request.
- **Limits:** only repos on a list Victor writes. Never merges. Never pushes to main. If the bug cannot be shown, it stops and says so.

### 5.2 Turn a recording into clips ready to post (Deepgram, Codex, ffmpeg)
- Stage 4 uses five compressed recordings under 45 MiB each in Tallow in. Keep the full frame in an upper band and place highlighted captions below. Check sample frames from every output. The media worker writes to memory-backed scratch space, then the broker verifies durable uploads in Box. Timing checks cannot catch a misheard proper noun.
- **In:** a video or sound file from Box. Keep Box multipart requests within 50 MiB total and each Deepgram call within 32,000,000 bytes. Shrink or split larger recordings first or refuse them with the reason.
- **Does:** Deepgram returns words with times, Codex picks up to three moments, ffmpeg cuts upright clips with captions burned in.
- **Out:** up to three MP4 files, 20 to 45 seconds, 720 by 1280, plus the full transcript.
- **Check:** each clip starts and ends at a sentence edge, every caption word is in the transcript for that time, length and size are right, sound is present.

### 5.3 Sort a pile of paperwork (Box, Codex)
- The December 29 rehearsal found no eligible personal receipts. All five piles are fictional. Each includes a photo, two number formats, a missing document, one extra document and one duplicate. Accept an OCR O/0 correction only against one unique reference with a bank amount matching both readings.
- **In:** a Box folder of receipts, invoices (PDF or photo) and optionally a bank list.
- **Does:** reads each one, renames copies as date, name, amount, files them in a new folder, builds one Excel workbook.
- **Check:** each row links to its file; each amount is found twice, once by the AI and once by OCR or PDF text, or it is marked "please check"; totals add up; anything in one list and not the other is named, including doubles.
- **Limits:** originals are never changed or removed. This is sorting, not tax advice.

### 5.4 Read something long and brief him (Pinecone, Codex)
- **In:** a PDF up to 300 pages, or a link.
- **Out:** a two-page PDF: what it says, what he must do, by when, with a quote and page number under every point.
- **Check:** plain code looks for every quote on the page it names. A quote that is not there word for word is deleted with its point. A point with no quote is not printed.
- **Pinecone's real work:** Tallow stores what it has read. A later question about the same document searches memory first and gets a smaller price. The receipt shows the price with and without that memory.

### 5.5 Keep watch and act (Sprites automations, Box)
- Preserve the agreed follow-up hold before dispatch. The rehearsal compares a real snapshot of https://fly.io/hackmas/ with the live page. A paused automation triggered one real wake and was removed. The live text was unchanged.
- **In:** a page, how often to look, and one of the four jobs above to do when it changes.
- **Does:** a Sprites automation wakes it, compares the readable text, goes back to sleep. On a real change it saves before and after to Box and starts the follow-up job at the price agreed.
- **Demo use:** it watches the Hack-mas page for the day's new partner challenge.
- **Check:** a changed clock, advert or counter on the page does not count as a change. Test with 20 harmless and 10 real changes.
- **Limits:** at most 4 looks a day per page, 2 pages.

### 5.6 Anything else
- The Stage 4 worker can produce a private text file. Unsupported work gets an explanation or a partial file. It cannot execute generated commands or access a service. The small, medium and large request bands end at 280, 2,500 and 20,000 normalized characters.
- Victor types any job. Tallow picks a small, medium or large ceiling by plain rules, shows it, then tries on its real computer with Codex.
- It must end one of three ways: "Done, here is the file", "Partly done, here is what is missing", or "I can't do that, and here is why". No fourth.
- Refused before pricing: anything that pays, sends messages, posts publicly, logs in as someone, or touches accounts that are not connected.

### 5.7 The night list
Victor writes several jobs on one screen. Tallow prices each one, shows the total, and he presses one button to agree. It runs them in order, sleeps in between and leaves a morning receipt: job, price, real cost, check result, link to the file. A job that fails does not stop the others.

### 5.8 Starting prices (measured in a local prototype at Fly.io's prices; not on Fly.io)

**December 29 measurements.** See [per-job prices](stage4/prices.json), [results and timelines](stage4/evidence/results.jsonl), [unsettled estimates](stage4/evidence/pending.json) and [the completed night](stage4/evidence/night2.json). Rejected jobs and incomplete fixture checks stay out of the pricing sample. Only exact, complete Fly intervals replace estimates. The stopping estimate is especially conservative for very short jobs. Keep the existing Stage 3 meter. A cold Codex start added a 2.814 MB write burst during the first night. Include the corresponding 400 ms stop margin in the fixed reserve. Release the unused portion. The memory follow-up offers 75 percent of the full quote, rounded down to whole hundredths of a cent.

| Piece of work | Local cost |
|---|---|
| One 30-second captioned upright clip | 0.020 cents |
| Take the sound out of a 108-second video | 0.001 cents |
| Install a small web project and its test tool | 0.014 cents |
| 40 seconds awake at 0.5 GB, doing nothing | 0.012 cents |

Stage 4 stores each measured run in stage4/prices.json. Amounts are integer billionths of a dollar. Include failed attempts in evidence and train each quote only on completed, settled runs. Initial ceilings in cents are 0.35 for voice, 0.15 for a public page, 0.02 for the fixed runaway and 0.45 for a follow-up with memory.

Waiting for the AI is likely to be the largest part of every job, because memory is billed while it waits. Keep memory low while waiting. Starting ceilings until there are real runs: watch look 0.05 cents, brief 0.6, clips 0.8, paperwork 1.0, bug fix 2.0, open job 0.5, 1.5 or 4.0.

## 6. What visitors can do, with no sign-in

Three visitor jobs run on tallow-porch. Aim to deliver a finished file in the first minute. Never use Victor's ChatGPT account, Box, GitHub or Pinecone for a visitor.

1. **Say something.** Accept audio up to 40 seconds and 4 MB. Keep the speaker's voice and exact words. Use a separate porch-only Deepgram connector with model improvement disabled, only with confirmed free credit and no card. Otherwise use free Workers AI with verified word times. Make a 720 by 1280 MP4 with synced word captions, an audio waveform and a replaceable dark background. Refuse silence, invalid formats and overlong recordings in plain words.
2. **Read this page for me.** Turn a public link into a short brief. Verify each quote in code against the page.
3. **Try to rob me.** Only the built-in runaway program runs. Stop it at the agreed 0.02¢ price.

**Ask my price** stays free. Return the price and eligibility without starting work. Remove CSV cleaning from the visitor jobs. Both file jobs must finish in 45 seconds or less from agreement on a sleeping Sprite in at least nine of ten tests each.

**So nobody can drain or abuse it**
- Daily visitor allowance = what is left of the porch's 53 cents divided by the days left until Jan 9. When it is used up, the page shows finished jobs and says when the porch opens again. Pricing still works, because the door does it.
- Each browser gets 3 jobs a day. A shared internet address gets 12 across all browsers. Keep the salted IP hash for 24 hours. Whole porch: 80 jobs a day, 1 running, 5 waiting. All of this is checked at the door before the porch is woken.
- "Read this page": http and https only, public addresses only. Check the address after DNS and after every redirect. Block private, local, link-local and metadata ranges and fly.io internal names. 5 MB and 10 seconds at most. No browser and no scripts.
- Text from a page or file is data. It is put in a marked block, the model has no tools, and its answer must fit a fixed JSON shape. Hidden orders inside it change nothing, because the model can only fill in that shape.
- Results are visible only at the visitor's own unguessable link and deleted after 24 hours. Nothing a visitor types appears on the public page.
- "Please don't paste private things. The free AI model may keep what it reads." shown next to the box, not in small print.

**Free AI.** `askFreeModel` runs one request at a time, at least three seconds apart. The December 27 test selected `@cf/google/gemma-4-26b-a4b-it` first and `@cf/openai/gpt-oss-20b` second. Try them in that order, then `prime-intellect/intellect-4:free`, then `z-ai/glm-5.3:free`. Use non-streaming JSON schema output, low or disabled thinking where supported, and zero price caps on OpenRouter with required parameters. Never buy credit. Send only the needed page excerpt. Validate every quote against the excerpt and the fetched text. The timed page path gives each model up to 11 seconds.
- Compare `@cf/qwen/qwen3-30b-a3b-fp8`, `@cf/google/gemma-4-26b-a4b-it`, `@cf/openai/gpt-oss-20b` and `@cf/meta/llama-3.3-70b-instruct-fp8-fast` on the same five page and five CSV tasks. Rank by correct results first and neuron use second. December 27 results were 10/10 each for Gemma, GPT-OSS and Llama. Their respective average estimates were 1.225, 4.202 and 6.047 neurons. Qwen returned 410 on every request. [Cloudflare retired it November 20](https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/). Leave it out of the live route.
- Gemma handled all ten short trials at zero AI charge. With Cloudflare disabled, Prime Intellect returned the correct CSV types at zero cost. See [the original evidence](evidence/connectors.json). On five [full NASA pages](evidence/pages.json) of 1,260 to 1,837 words, all 15 quotes matched. Reported tokens imply 19.418376 neurons per page, about 309 calls per 6,000 neurons before retries and reservations. Keep the overall 80 jobs per day and three per visitor.
- Count UTC daily usage persistently. Cloudflare has 10,000 free neurons per account each day. Stop Tallow at 6,000. Reserve before sending, use actual token counts and the [published model rates](https://developers.cloudflare.com/workers-ai/platform/pricing/) to estimate consumed neurons, and keep the reservation if counts are missing. Stop OpenRouter at 40 calls per day including failed attempts. No paid variants.
- Honor Retry-After on 429 and move to the next model. Four calls maximum per visitor job including the retry. To keep that ceiling, reserve the last available call for one retry at the door after at least five minutes. The Sprite exits while queued. Carry the measured computer cost forward. After exhaustion show “The free AI is busy. Nothing was charged for the AI. Try again later.” The voice and runaway jobs remain available.

## 7. Victor's side

- One private page at `/house`: the to-do box, prices, agree button, results, stop button. Sign-in is a long random key he opens once, stored as a secure cookie; the door keeps only its hash. WorkOS sign-in may replace it at the end if everything else is finished and Victor agrees to open that account.
- He picks which finished jobs are shown publicly. Nothing of his is public until he presses "show this one".
- Connector access: turn off "allow all sprites" on every connector. House connectors match only `tallow-house`; Workers AI, OpenRouter and the separate speech connector only `tallow-porch`. Fly matches prefixes. Combine the prefix with the matching `tallow:house` or `tallow:porch` label and verify a single authorized Sprite. Never reuse those labels on matching names.
- On both Sprites, give `worker` no routed network and run each worker in a private network namespace. Reinstall the UID rules after a cold start. On the house, `worker` cannot reach the connector gateway. A small broker owned by another user makes the connector calls it needs, one named action at a time (`openDraftPR`, `boxUpload`, `transcribe`, `remember`, `recall`), so code inside a repo cannot use his accounts. The supervisor binds exactly one action and its data. A worker may ask only for the granted name through its pipe. Refuse arbitrary HTTP, arguments and replay.

**AI for his jobs, tried in this order, first one that works from our code (CHECK all):**
1. The Codex connector on his ChatGPT plan. Fly.io says availability varies by account. Run the example from the connector's own page.
2. Use the installed house Codex program with device approval. The Fly catalog still had no Codex entry on December 27. The only credential exception is `/opt/tallow/identity/auth.json` owned by `tallow-broker` with mode 600 inside a directory of mode 700. Run a single instance under the identity lock. Never copy a desktop sign-in. Keep credentials out of arguments, environment, output, logs, worker access and the porch. At final shutdown stop the broker, run Codex logout as its owner with that private home, remove the remaining private directory and verify absence on both Sprites.
3. OpenRouter free models, with a smaller job list. Tell Victor before choosing this.

**December 27 sign-in check.** Fly confirmed both Sprites cold at 17:36:49 UTC. At 19:37:18 UTC the house was still cold. A fresh broker process answered 17 + 25 with 42 without a new login. The worker could neither open the file nor use the broker identity. The two-hour test establishes persistence for this interval. It does not establish an indefinite session. Keep logout and removal in the final shutdown checklist.

## 8. The room and the shelf

Tallow is a candle that does your work. It has one dollar of wax, and everything it burns turns into something finished. Each finished job becomes an object on a shelf in its room. Clicking an object opens the real file and receipt, subject to its owner's access. Visitor results never appear in public listings. Only generic titles appear in visitor metadata.

**Watch last night** replays Victor's real night from its saved timeline. Save the list, each price, jobs, sleep between jobs and the morning receipt. Every job keeps events in memory, then saves JSON lines once at the end. Each event has t_ms, type, say and cents. Allowed types are woke, reading, listening, thinking, making, checking, sealed, stopped, failed and asleep. Plain code writes say in 60 characters or fewer from actual values. Exclude AI text, private names, paths and keys. The last amount must match the current receipt.

Stage 4 supplies plain state, quote, agree, job and night functions with fixtures. Page design and Vercel deployment are separate future work.

## 9. Data

```
job(id, owner 'victor'|'visitor', type, title, price, reserved_at, started_at, ended_at,
    cost, state 'quoted'|'agreed'|'running'|'done'|'partly'|'failed'|'stopped'|'lost'|'refused',
    check_json, result_url, public 0|1)
meter(ts, cpu_seconds, mem_gb_seconds, disk, requests, dollars)
flycount(ts, sprite, cpu_seconds, mem_byte_seconds, dollars, covers_until)
diary(day, text, sound_url, source_job_ids)
memory(doc_id, title, pages, pinecone_namespace, read_at)
watch(id, url, every, last_hash, last_look, follow_up_json, price)
```

SQLite on each Sprite is the truth. The door keeps a copy that is replaced only by a newer sequence number. Receipts are one line of JSON each, appended to a file, each with the hash of the line before.

## 10. Build stages. Do not start one until the one before has passed

**Stage 1. Safety and the first test (rehearsal Sprites).**
1. flyctl 0.5.34 or later; Victor signs in. List everything on the account and the month's usage. Report anything already there. Remove nothing.
2. Confirm Sprites 2. Create a throwaway Sprite, set its limit to 1 cent before anything runs, write a file, run a busy loop. Record how long until Fly.io stops it, how far past 1 cent it went, and that after raising the limit by a few cents the file is still there. Then delete that Sprite.
3. Create `tallow-house` with the 100-cent limit, read it back. Run the meter through ten small jobs (sleep, CPU, memory, disk, one ffmpeg clip). Wait 10 minutes and compare with the usage API.
4. **Pass:** Fly.io's limit stops a Sprite and keeps its files; own meter and Fly.io's count agree within 10 percent on the total; 20 of 20 runaway programs are stopped at or under their price; account usage under 25 cents. Between 10 and 25 percent apart: apply the correction factor and repeat once. Worse than that, or the limit does not stop the Sprite: STOP and report.

**Stage 2. Connectors.** Victor approves Codex, GitHub, Box, Deepgram, Pinecone, Workers AI and OpenRouter. Verify each with real data from our code. Test ten visitor tasks at zero AI charge and a deliberate Workers AI outage. Require 10/10 and an honest fallback. Deny every cross-Sprite connector call, direct worker access, Codex access and unknown broker actions. Scan both Sprites, logs, repo and Git history. Keep the original three short meter comparisons for diagnosis. Sections 4.3 and 4.4 replace the old percentage test. Require verified 100¢ and 50¢ limits, monthly usage under 50¢ and a zero bill.

**Stage 3. The core.** Run section 11 money tests with pretend jobs only. The [December 27 results](evidence/stage3.md) retain the failed first stop, corrected repeat and settled receipts. The house broker must answer after two hours completely cold without interactive sign-in. Keep the separate spending limits of 100¢ and 50¢ and the rehearsal budgets of 20¢ and 2¢.

**Stage 4. The jobs.** Run clips, bug fixes, briefs, paperwork and watch. Try the open job only after all five pass. For each of the first four, verify five distinct inputs in a row, a rejection with a plain reason and every settled cost within price. Test watch on 20 harmless edits, 10 real changes and one actual automation wake. Exercise all three porch jobs, including 20 runaway attempts, ten different voice inputs and ten public pages. Measure from agreement on a cold Sprite. Keep the night list and all job timelines. Supply state, quote, agree, job and night as plain functions. No page or Vercel in this stage.

**Stage 5. The door and the porch.** **Pass:** from a phone, signed out, all three visitor jobs and free quoting work; the abuse tests in section 11 pass; the page loads with both Sprites asleep and with both unreachable.

December 29 and 30 implementation details supersede the earlier prototype.

- The public address is https://trytallow.vercel.app. During rehearsal keep the public and private switches time limited. The daily visit limit is three accepted jobs per browser and twelve per IP, with a UTC reset. Never change it for calibration.
- Voice prices in cents are 0.05 through 8 seconds, 0.06 through 20, 0.07 through 25, 0.08 through 32 and 0.09 through 40. Public reading costs at most 0.03 cents. Keep the measured data in stage5/testing. Encode the voice separately with a 450 ms lead and 800 ms tail. Verify decoded sound and captions before delivery.

- Deploy only web/ with the Vercel CLI. Keep design/ and private inputs outside the build. The Hobby project uses private Blob and free Upstash Redis. The door has separate scoped Fly credentials for private porch HTTP, usage reads and house scheduling. Fly requires start, stop and exec for automation writes. Authenticate requests with the door signature and a fresh nonce. Only the public verification key goes to the Sprites. No public Sprite ingress.
- The door stores a hash of a single-use house link, exchanges it for a secure HttpOnly session and locks after five failed attempts. House jobs and results stay private until explicitly shared. Use separate UTC automations for delayed jobs, sleep after each and clear the automations on final status retrieval. Confirm removal in the rehearsal.
- The approved December 29 display is limited to the Maven film, Trove draft 1, the NIST brief, a test pile of made-up receipts and the Hack-mas change report. Keep other titles, recordings and links out of the build. A rehearsal has its own date and elapsed time. The saved log stays intact. Only terminal costs advance the replay total.
- The porch converts sound to mono WAV and renders the supplied three loops with word highlights, original voice and a preview at 30 percent. A short-lived URL permits one private upload per file. Redis tracks expiry and the door rejects access at 24 hours. Sweep expired files on use and daily. Never enumerate Blob contents. Voice samples need separate approval.
- Keep the Stage 3 meter. Use the maximum measured live cost plus stopping reserve, add 30 percent and round up to the next hundredth of a cent for successful work. The growing runaway has its own fixed price of 0.03 cents. Only complete Fly intervals can replace estimates. Keep the three incomplete December 29 windows marked estimated. Stage limits are 10 cents on the house and 20 on the porch. Before January, require the new limits and a fresh ledger before enabling work.

**Stage 6. Full rehearsal.** Night of Wed Dec 30: Victor's real list, at least five jobs. **Pass:** in the morning every job has a result or an honest failure, the receipt adds up to the meter, and account usage in December is under 2 dollars.

**Stage 7. Real life.**
- Dec 31 before 21:00 Lagos. Verify the new limits after testing. Keep rehearsal data separate from the real dollar.
- Jan 1 at 00:00 UTC (01:00 Lagos) starts the real dollar. The agreed list starts five minutes later.
- Jan 1 morning: Victor picks what to show. Record the demo. Submit the same evening. The form closes Sat Jan 2, 08:59 Lagos.
- Jan 2 to 9: hands off. It must still be alive while judges look, so the porch allowance is spread to Jan 9 and Victor's own jobs stop when the house has 15 cents left.

## 11. Tests that must exist and pass

- **Money.** For each of single process, multiple processes, growing memory and detached children, use 14 jobs at 0.02¢ and one at 0.30¢. All 60 must stop under or at price LIVE, with zero workers left. Check the 56 small jobs together against 1.12¢ SETTLED and each large job against 0.30¢. Submit 300 simultaneous orders. Total promises must fit. Kill the service and separately stop the Sprite cold mid-job. Each must preserve spend, charge the full hold and mark the job lost. Refuse negative, zero, huge and nonnumeric prices. Move the application clock both ways and check the same price, limit and monotonic timing.
- **Quotes:** 1,000 true quotes accepted, 1,000 changed or wrong-page quotes refused.
- **Paperwork:** 300 made-up piles with gaps, strays, doubles and mixed number styles; every one named.
- **Bug fix:** a fix that breaks another test, and a "test" that passes on the old code, are both rejected.
- **Abuse:** private addresses, redirects to private addresses, DNS that changes, 50 MB files, zip bombs, CSV formulas starting with = + - @, pages with hidden orders, 200 requests in a minute, unsigned calls to the porch, the porch asking for GitHub.
- **Page:** 360 pixels, keyboard only, reduced motion, sound off, Sprites asleep, Sprites gone.

The optional prototype guides `meter.py`, `t1.py` and `t3.py` were absent from the Stage 1 checkout. Write independent tests in `tests/`.

## 12. What to hand in

- **Repo** `ELLA0VICTOR/tallow`, MIT licence, first commit on or after Dec 26. README under 1,200 words, first screen: the one line, the live link, the video, "check it yourself" in four clicks, last night's real receipt. Then what the dollar covers, how the limit works, which connector does what, what failed, limits. No email address, billing screenshot or card digits.
- **Form answers:** agent name; one or two sentences; connectors used; public repo; public demo link; post link tagging @flydotio; anything else.
- **Demo, 60 seconds:** 0 to 5 the to-do list and "I gave an AI one dollar". 5 to 20 prices appear, he agrees, night falls. 20 to 40 morning: the clip plays, the pull request, the workbook, the receipt. 40 to 52 the overspend button, stopped at the price. 52 to 60 the candle and the link. Continuous lively voice, captions that match it, no on-screen labels about speed or edits. Only real results from the real run.
- **Connector list to claim** only if each one did real work in the real run: Codex (describe the local fallback separately), GitHub, Box, Deepgram, Pinecone, Cloudflare Workers AI, OpenRouter.

## 13. Not in this version

Phone app, payments, sending email or messages, public posting, visitors' own accounts, live voice calls, more than two Sprites after Stage 1, any second Fly.io account, any paid plan.

## 14. Known weak points, kept in the README

- Fly.io's count is about five minutes late, so for a few minutes the page shows only Tallow's own.
- The AI's cost is real and is not in the dollar.
- A project called Tallow already exists: a terminal coding agent by dungle-scrubs, archived in November 2026. Not related.
- Projects in which an AI must survive on money exist (Automaton, Mortal AI), and spending guards for agents exist. The difference here is one real meter for both price and life, with a normal person's jobs getting done.

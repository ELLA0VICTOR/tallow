<p align="center">
  <a href="https://trytallow.vercel.app/"><img src="docs/images/tallow.svg" width="88" height="88" alt="Tallow candle" /></a>
</p>

<h1 align="center">Tallow</h1>

<p align="center"><strong>I gave an AI a dollar and a to-do list.</strong><br />
It prices every job before it starts, works while I sleep and stops at the agreed price.</p>

<p align="center">
  <a href="https://trytallow.vercel.app/"><strong>Try Tallow</strong></a> ·
  <a href="#judge-guide">Judge guide</a> ·
  <a href="#the-first-real-night">Real receipt</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="https://youtu.be/4Ym4-mkYZaw"><strong>Watch the demo on YouTube ↗</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Fly.io-Sprites-7C3AED?style=for-the-badge&amp;labelColor=26211E&amp;logo=flydotio&amp;logoColor=white" alt="Fly.io Sprites" />
  <img src="https://img.shields.io/badge/Next.js-16-373737?style=for-the-badge&amp;labelColor=26211E&amp;logo=nextdotjs&amp;logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-087E9D?style=for-the-badge&amp;labelColor=26211E&amp;logo=react&amp;logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&amp;labelColor=26211E&amp;logo=typescript&amp;logoColor=white" alt="TypeScript 5" />
</p>
<p align="center">
  <img src="https://img.shields.io/badge/Node.js-22-387A38?style=for-the-badge&amp;labelColor=26211E&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 22" />
  <img src="https://img.shields.io/badge/SQLite-Ledger-14577A?style=for-the-badge&amp;labelColor=26211E&amp;logo=sqlite&amp;logoColor=white" alt="SQLite Ledger" />
  <img src="https://img.shields.io/badge/FFmpeg-Video-30743B?style=for-the-badge&amp;labelColor=26211E&amp;logo=ffmpeg&amp;logoColor=white" alt="FFmpeg Video" />
  <img src="https://img.shields.io/badge/WebGL-2-A34233?style=for-the-badge&amp;labelColor=26211E&amp;logo=webgl&amp;logoColor=white" alt="WebGL 2" />
  <img src="https://img.shields.io/badge/License-MIT-8C5935?style=for-the-badge&amp;labelColor=26211E" alt="License MIT" />
</p>

## Judge guide

**[Open Tallow](https://trytallow.vercel.app/)** in a browser. No account, installation, microphone or payment required. Start with the replay. It works even when the daily jobs are gone.

### 1. Verify the overnight work · no job used

1. Choose **See the first real night**. Five jobs appear with their agreed prices. Watch the clock move from 01:05 to 06:05, or choose **Skip to the morning**.
2. Open **The morning receipt**. Check the wax seal and the arithmetic below. Fly.io supplied the final count. Tallow’s live estimate appears alongside it.
3. Open a clip or [inspect the draft fix](https://github.com/ELLA0VICTOR/trove/pull/7). The replay uses the January 1 log and saved outputs. It never runs those jobs again.

| Agreed | Used · Fly.io | Given back | Tallow’s estimate |
|---:|---:|---:|---:|
| **2.89¢** | **0.2605¢** | **2.6295¢** | 0.5204¢ |

### 2. Test the spending limit · one live job

Choose **Try to steal its dollar**. Note the **0.03¢** ceiling before pressing **Start the robbery**. The program keeps growing until the supervisor stops it. Select **See the receipt** and check that usage stayed at or below the ceiling. Tallow checks that no process remains before it reports a clean stop.

### 3. Take a result home · one live job

Choose **Turn my voice into a film** → **Use one of Victor's recordings**. Read the price, press **Agree**, then play the captioned film. Choose **Save the film** or **Save the receipt**. Visitor files expire after 24 hours.

Prefer text? Choose **Read a long page for me** → **Read Faraday on candles, 1861** → **Agree**. Compare the three explanations and their exact quotations with [Faraday’s text](https://www.gutenberg.org/cache/epub/14474/pg14474.txt).

> **If Tallow is waking up**, leave the tab open. It retries automatically. If live jobs are closed, use **Watch an earlier film**, **Read an example** or the [overnight results](https://trytallow.vercel.app/#night). The page gives the next opening time in your time zone when another day is available.

## The first real night

<p align="center">
  <a href="docs/images/morning.png"><img src="docs/images/morning.png" width="72%" alt="Desktop replay at sunrise with the finished jobs on the shelf" /></a>
  <a href="docs/images/mobile.png"><img src="docs/images/mobile.png" width="25%" alt="The same morning on a 360-pixel screen with the receipt button" /></a>
</p>

**January 1, 2027 · 5 of 5 passed · 5 hours and 1 second.** The table keeps the original precision. The live receipt rounds to four decimal places.

| Job | Lagos time | Agreed (¢) | Tallow (¢) | Fly.io (¢) |
|---|---|---:|---:|---:|
| Three legal defense clips · [1](web/public/night/clip-1.mp4) · [2](web/public/night/clip-2.mp4) · [3](web/public/night/clip-3.mp4) | 01:05:02–01:05:35 | 0.95 | 0.2543902 | 0.0967947 |
| [Trove draft #7](https://github.com/ELLA0VICTOR/trove/pull/7) | 01:09:02–01:09:58 | 1.00 | 0.1388026 | 0.1397416 |
| [Vercel terms](https://trytallow.vercel.app/night/terms.txt) | 01:13:02–01:13:12 | 0.88 | 0.0973916 | 0.0207157 |
| Hack-mas baseline | 01:17:04–01:17:04 | 0.03 | 0.0149140 | 0.0017711 |
| [Second reading](https://trytallow.vercel.app/night/watch.txt) | 06:05:03–06:05:03 | 0.03 | 0.0148915 | 0.0014780 |
| **Total** | **5h 00m 01s** | **2.89** | **0.5203899** | **0.2605011** |

**2.89¢ − 0.2605011¢ = 2.6294989¢ returned.** The clips passed picture, sound and timing checks. The chart test failed before the fix and the full suite passed afterwards. Six quotations matched the Vercel pages. Each watch took under a second. The second reading found no change.

## How it works

| Step | What happens | Inspect the code |
|---|---|---|
| Quote | Tallow reserves the agreed price before work starts. | [Quote and reservation](web/server/porch.ts) · [Ledger](src/bank.ts) |
| Run | Fly automations wake the private Sprite on schedule. A separate Sprite runs visitor jobs. | [Scheduler](web/server/life.ts) · [Visitor runner](stage5/porch/run.ts) |
| Stop | A supervisor reads workload counters and stops the process group before the next interval could exhaust its budget. | [Meter](src/meter.ts) · [Stopper](src/cost.ts) |
| Settle | Tallow estimates storage requests while working. Fly’s usage arrives later and replaces the estimate. | [Usage](web/server/usage.ts) · [Night data](web/server/rehearsal.json) |

### What the dollar covers

The candle tracks CPU, memory and storage across both Fly.io Sprites from midnight UTC on January 1. Visitors share the same dollar. It could cover 383 sets of these five job windows before idle storage, writes and other overhead. Sleeping still incurs storage charges.

**The AI’s cost is outside the dollar.** Victor’s ChatGPT plan covers private Codex work. Inference and speech use separate free allowances. Vercel hosts the page, Blob holds temporary files and Upstash Redis keeps the latest count. These services have their own limits.

### Connectors

| Connector | Work performed |
|---|---|
| Box | Stored the source recording and verified finished files. |
| GitHub | Opened the tested Trove fix as a draft for human review. Tallow never merges. |
| Deepgram | Returned timed words for captions. |
| Cloudflare Workers AI | Produced explanations for public pages. Code checks each quotation against the source. |

The worker can request only [named actions](stage4/broker.ts). Visitors cannot use the private Codex sign-in.

### Limits and failures

- **Lifetime budget.** Fly’s monthly limits are 40¢ for private work and 55¢ for visitors. Tallow uses lower ceilings of 37¢ and 53¢, with 8¢ reserved on the private side. Fly’s limits can lag. The candle never refills.
- **Visitor access.** Up to three jobs per browser, twelve per network and eighty overall each UTC day through January 9. One runs at a time and five can wait. A free allowance can run out sooner.
- **Observed failures.** A stale usage reading once hid both job buttons during startup. The page now retries for at least a minute and recovers automatically. A separate Mars reading reached its price before completion and stayed stopped. A transfer can also fail after a film passes its checks.

[Earlier experiments](evidence/earlier-stages.md) · [Project specification](TALLOW-SPEC.md) · [MIT license](LICENSE)

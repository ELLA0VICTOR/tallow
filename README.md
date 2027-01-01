# Tallow

I gave an AI a dollar and a to-do list. It names a price for each job, works while I sleep and stops at the price.

[Try Tallow](https://trytallow.vercel.app) · **Video** [link pending]

## Check it yourself in four clicks

1. Open [the live page](https://trytallow.vercel.app).
2. Choose **Turn my voice into a film**.
3. Choose **Use one of Victor’s recordings**. Read the price.
4. Press **Agree**. Watch the meter, then play the film and compare the receipt with the price.

No account or microphone required. If the day is full, watch an earlier example instead. You can also try to steal the dollar. That button runs a fixed program that keeps growing until the supervisor stops it.

## First real night · January 1, 2027

All five jobs passed. Times are in Lagos and amounts are in cents. [Open the receipt and results](https://trytallow.vercel.app/#night).

| Job | Start–finish | Agreed | Tallow | Fly.io |
|---|---|---:|---:|---:|
| Three legal defense clips | 01:05:02–01:05:35 | 0.95 | 0.2543902 | 0.0967947 |
| [Trove draft #7](https://github.com/ELLA0VICTOR/trove/pull/7) | 01:09:02–01:09:58 | 1.00 | 0.1388026 | 0.1397416 |
| [Vercel terms](https://trytallow.vercel.app/night/terms.txt) | 01:13:02–01:13:12 | 0.88 | 0.0973916 | 0.0207157 |
| Hack-mas baseline | 01:17:04–01:17:04 | 0.03 | 0.0149140 | 0.0017711 |
| [Second reading](https://trytallow.vercel.app/night/watch.txt) | 06:05:03–06:05:03 | 0.03 | 0.0148915 | 0.0014780 |
| **Total** | **5h 00m 01s** | **2.89** | **0.5203899** | **0.2605011** |

**2.6294989¢ released.** The clips passed picture, sound and timing checks. The chart test failed before the fix and the full suite passed afterwards. Six quotations matched the Vercel pages. The watch found no change. The two readings each took less than a second.

## What the dollar buys

The candle tracks Fly.io computer time and storage on two Sprites starting at midnight UTC on January 1. A visitor spends from the same candle as Victor. **The AI’s cost is outside the dollar.** AI subscriptions, free inference, speech credits, hosting and storage outside Fly have separate costs and allowances. A dollar does not buy unlimited AI use.

A Next.js page on Vercel Hobby takes requests and keeps the last count in Upstash Redis. Victor can agree to a whole list in advance. Fly automations wake the private computer for each job, even with the laptop off. When a job finishes, the computer sends a notice. The server fetches the result over an authenticated connection and removes the alarm. A failed job stays on the receipt.

## What stops the work

Plain code quotes each job and reserves its price. A supervisor measures the workload and stops the process group before the next interval could exceed the price. A local SQLite ledger survives sleep. Storage requests are estimated. Fly’s own usage arrives later, so the first count can differ from the settled receipt. The candle also pays for storage and writes between jobs, even during sleep. A dollar covers 383 sets of those five job windows before that overhead.

Fly’s monthly limits are 40¢ for private work and 55¢ for visitors. Tallow sets lower ceilings of 37¢ and 53¢ and keeps 8¢ of the private share in reserve. The visitor share is divided across the remaining days through January 9 inclusive. Each browser gets up to three jobs daily. Browsers sharing one internet address get up to twelve between them. Across the site, up to 80 can run per day, one at a time with five waiting. The money or a free service can run out first. February brings no refill.

## What handles each job

- **Box** stores private inputs and checked outputs. **GitHub** receives tested draft changes for review. Tallow never merges them.
- **Deepgram** returns timed words. The film renderer checks the sound and timing. Victor’s three samples also have hand-checked captions matched by file digest.
- **Cloudflare Workers AI** explains passages for visitors. Code checks every quotation against the source.
- **Codex** runs locally under a separate private identity using Victor’s ChatGPT subscription. Visitors cannot use it. Workers request named actions through a broker.
- **Vercel Blob** holds temporary visitor files. Links expire after 24 hours. Approved examples ship with the site.

## What went wrong

A stale usage reading could hide the buttons on the first visit. The page now waits at least a minute for a fresh reading and recovers automatically. In a separate public page test, the Mars reading hit its limit before it could finish. It stayed stopped. Transcripts can miss names, and a file transfer can fail even after a render passes its checks.

Fly’s limit is delayed and excludes some charges. The system depends on available free allowances. A shared network can exhaust a visitor’s IP quota. This project is unrelated to the archived Tallow coding agent by dungle-scrubs.

[Earlier experiments](evidence/earlier-stages.md) · [Specification](TALLOW-SPEC.md) · [MIT licence](LICENSE)

# Tallow

I gave an AI a dollar and a to-do list. It names a price for each job, works while I sleep and stops at the price.

[Try Tallow](https://trytallow.vercel.app) · **60-second video** — link to come after the real night.

## Check it yourself in four clicks

1. Open [the live page](https://trytallow.vercel.app).
2. Choose **Turn my voice into a film**.
3. Choose **Use one of Victor’s recordings**. Read the price.
4. Press **Agree**. Watch the meter, then play the film and compare the receipt with the price.

No account or microphone required. If the day is full, watch an earlier example instead. You can also try to steal the dollar. That button runs a fixed program that keeps growing until the supervisor stops it.

## First real night · January 1, 2027

| Agreed | Used | Given back | Started | Finished | Checks |
|---|---|---|---|---|---|
| Pending | Pending | Pending | Pending | Pending | Pending |

Public results and a link to the real receipt will go here after review. The December replay is a rehearsal. It shows only the jobs Victor approved for publication.

## What the dollar buys

The candle tracks Fly.io computer time and storage on two Sprites starting at midnight UTC on January 1. A visitor spends from the same candle as Victor. AI subscriptions, free inference, speech credits, hosting and storage outside Fly have separate costs and allowances. A dollar does not buy unlimited AI use.

A Next.js page on Vercel Hobby takes requests and keeps the last count in Upstash Redis. Victor can agree to a whole list in advance. Fly automations wake the private computer for each job, even with the laptop off. When a job finishes, the computer sends a notice. The server fetches the result over an authenticated connection and removes the alarm. A failed job stays on the receipt.

## What stops the work

Plain code quotes each job and reserves its price. A supervisor measures the workload and stops the process group before the next interval could exceed the price. A local SQLite ledger survives sleep. Storage requests are estimated. Fly’s own usage arrives later, so the first count can differ from the settled receipt. The candle also covers overhead outside job windows.

Fly’s monthly limits are 40¢ for private work and 55¢ for visitors. Tallow sets lower ceilings of 37¢ and 53¢ and keeps 8¢ of the private share in reserve. The visitor share is divided across the remaining days through January 9 inclusive. Each browser gets up to three jobs daily. Browsers sharing one internet address get up to twelve between them. Across the site, up to 80 can run per day, one at a time with five waiting. The money or a free service can run out first. February brings no refill.

## What handles each job

- **Box** stores private inputs and checked outputs. **GitHub** receives tested draft changes for review. Tallow never merges them.
- **Deepgram** returns timed words. The film renderer checks the sound and timing. Victor’s three samples also have hand-checked captions matched by file digest.
- **Pinecone** supports retrieval from public documents. Private documents stay out of shared memory.
- **Cloudflare Workers AI** selects passages from public pages. **OpenRouter** is a free-model fallback. Code checks each quotation against the source.
- **Codex** runs locally under a separate private identity using Victor’s ChatGPT subscription. Visitors cannot use it. Workers request named actions through a broker.
- **Vercel Blob** holds temporary visitor files. Links expire after 24 hours. Approved examples ship with the site.

This is the list of available integrations. Real-night usage will be reported separately.

## What went wrong

The rehearsal finished while the private page still showed a waiting list. The door now receives completion notices. A transfer receipt without a Total label went to review. Ambiguous numbers still go to review. A slow page can hit its price before three quotations are ready. An upload can fail after rendering, and automatic transcripts can miss names. The supervisor still stops at the agreed price.

Fly’s limit is delayed and excludes some charges. The system depends on available free allowances. A shared network can exhaust a visitor’s IP quota. This project is unrelated to the archived Tallow coding agent by dungle-scrubs.

[Earlier experiments](evidence/earlier-stages.md) · [Specification](TALLOW-SPEC.md) · [MIT licence](LICENSE)

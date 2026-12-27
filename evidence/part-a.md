# Meter check, December 27

All amounts are in cents. Totals use unrounded inputs. The original files store dollars. Raw uses the local counters before any allowance. Historical applies each short run’s original multiplier to each part so the total matches the receipt at the time. The large run uses separate allowances fixed before the test.

| Run | Source | CPU | Memory | Hot disk | Requests | Total |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Short 1 | Raw | 0.052022 | 0.013185 | 0.000320 | 0.026000 | 0.091526 |
| Short 1 | Historical | 0.064027 | 0.016227 | 0.000394 | 0.032000 | 0.112648 |
| Short 1 | Fly | 0.052608 | 0.020159 | 0.000177 | 0.049594 | 0.122537 |
| Short 2 | Raw | 0.052112 | 0.011625 | 0.000327 | 0.026500 | 0.090565 |
| Short 2 | Historical | 0.069769 | 0.015564 | 0.000438 | 0.035479 | 0.121250 |
| Short 2 | Fly | 0.052450 | 0.017955 | 0.000159 | 0.052028 | 0.122593 |
| Short 3 | Raw | 0.052279 | 0.012736 | 0.000337 | 0.026000 | 0.091353 |
| Short 3 | Historical | 0.072146 | 0.017576 | 0.000466 | 0.035880 | 0.126068 |
| Short 3 | Fly | 0.052872 | 0.018772 | 0.000169 | 0.037426 | 0.109239 |
| Large 1 | LIVE | 1.045722 | 0.186522 | 0.003528 | 0.149605 | 1.385378 |
| Large 1 | SETTLED | 1.035793 | 0.181320 | 0.001608 | 0.261522 | 1.480242 |

The three short runs are in `mixed-1.json` through `mixed-3.json` and the corresponding `mixed-fly-*.json` files. The new run used [four bounded tasks](../stage3/house.ts). The worker wrote and verified 16 MiB, touched 224 MiB, cut six seconds of synthetic video and repeatedly encoded the clip, then waited 40 seconds. All four finished with empty worker cgroups. Elapsed time was 548.73 seconds.

[The LIVE record](part-a-1.json) used 127 local writes and output events. Multiplying by the short-run peak plus 20% gave 299.210 estimated writes. [Fly's complete report](part-a-1-fly.json) returned 523.043 writes for the same interval, including 446.149 during video. The request allowance fell short by 0.111916¢. The other three allowances covered 0.017052¢ of that gap. The remaining 0.094864¢ undercount is 6.41% of actual cost. The stop rule ruled out a second run.

[The five receipt revisions](part-a-1.receipts.jsonl) replace the estimates with 1.464443¢ for the jobs plus 0.015799¢ for being awake. The latter sums five separately measured gaps. Their combined cost matches the independent whole-window query to six decimal places. This test did not enable a live spending balance or authorize any orders.

The observed rate of 523.043 / 127 is over twice the previous peak. Adding the requested margin to this observation gives 4.942139 writes per event. A future test should measure a mix of workloads before relying on that estimate. No rates or results were changed after the test.

"""The fixed porch runaway. No arguments, external input or network."""
import math
from time import monotonic, sleep

start = monotonic()
checkpoint = 4.5
candidate = 1
found = 0
while True:
    now = monotonic()
    elapsed = now - start
    # Increase the CPU share from 3% to 100%, then keep searching forever.
    deadline = now + min(0.1, 0.003 + 0.004 * elapsed**2)
    while monotonic() < deadline:
        candidate += 2
        if all(candidate % n for n in range(3, math.isqrt(candidate) + 1, 2)):
            found += 1
    if elapsed >= checkpoint:
        # Make progress recoverable in a fresh output. The storage-rate
        # spike enters the same stop projection as for other file jobs.
        with open(f"primes-{int(checkpoint * 2)}.txt", "x", encoding="ascii") as output:
            output.write(f"{found} odd primes through {candidate}.\n")
        checkpoint += 0.5
    sleep(max(0, now + 0.1 - monotonic()))

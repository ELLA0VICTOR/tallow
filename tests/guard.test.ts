import assert from "node:assert/strict"
import { test } from "node:test"
import { verify } from "../stage1/guard.ts"

test("only a matching, active limit permits a start", () => {
  const limit = { amount_cents: 1, month_spend_cents: 0, reached: false }
  const response = { sprite: "test", spend_limit: limit }
  assert.equal(verify(response, "test", 1), limit)
  assert.throws(() => verify(response, "house", 1))
  assert.throws(() => verify(response, "test", 100))
  for (const wrong of [null, {}, { ...limit, reached: true }, { ...limit, month_spend_cents: 1 },
      { ...limit, amount_cents: "1" }, { ...limit, reached: undefined }]) {
    assert.throws(() => verify({ ...response, spend_limit: wrong }, "test", 1))
  }
})

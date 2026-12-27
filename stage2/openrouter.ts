// Offline validation for the initial catalog and strict JSON probe.
// Live calls go through the shared porch ledger.
import { isDeepStrictEqual } from "node:util"

const candidates = ["prime-intellect/intellect-4:free","z-ai/glm-5.3:free"]
const expected = { ok: true }
type Model = { id: string, supported_parameters: string[], pricing: Record<string, string> }
export function eligible(m: Model) {
  return /^[a-z0-9~_.-]+\/[a-z0-9_.-]+:free$/.test(m.id) &&
    m.supported_parameters?.includes("structured_outputs") &&
    m.pricing?.prompt === "0" && m.pricing.completion === "0" &&
    Object.values(m.pricing).every(price => /^0(\.0+)?$/.test(price))
}

export function freeRequest(model = candidates[0]) {
  if (!candidates.includes(model) || !model.endsWith(":free")) throw Error("Only free variants allowed")
  return {
    model, max_tokens: 2048, temperature: 0, reasoning: { effort: "low" },
    provider: { require_parameters: true, max_price: { prompt: 0, completion: 0, request: 0 }, allow_fallbacks: false },
    response_format: { type: "json_schema", json_schema: {
      name: "check", strict: true, schema: { type: "object", additionalProperties: false,
        properties: { ok: { type: "boolean" } }, required: ["ok"] }
    } },
    messages: [{ role: "user", content: 'Return only the JSON object {"ok":true} with no other fields.' }]
  }
}

type Completion = { choices: Array<{ message: { content: string }, finish_reason?: string }>, usage: { cost: number } }
export function verifyResult(result: Completion) {
  if (result.usage?.cost !== 0) throw Error("cost")
  if (result.choices.length !== 1) throw Error("choices")
  const [answer] = result.choices
  if (answer.finish_reason === "length") throw Error("truncated")
  let value: unknown
  try { value = JSON.parse(answer.message.content) } catch { throw Error("non-json") }
  if (!isDeepStrictEqual(value, expected)) throw Error("wrong-fields")
  return { cost: result.usage.cost, verified: expected }
}

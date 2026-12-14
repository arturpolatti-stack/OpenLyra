/**
 * The one place the live model runs call the Anthropic API. Opt-in: callers skip
 * when ANTHROPIC_API_KEY or LLM_MODEL is not set. The key never leaves the
 * machine running the eval, and nothing here is part of the product.
 */

import type { Ask } from './llmCompare'

declare const process: { env: Record<string, string | undefined> }

export const liveModelConfigured = (): boolean =>
  Boolean(process.env.ANTHROPIC_API_KEY && process.env.LLM_MODEL)

export const askAnthropic: Ask = async prompt => {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY!,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.LLM_MODEL,
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }],
    }),
  })
  if (!res.ok) throw new Error(`model call failed: ${res.status}`)
  const body = (await res.json()) as { content: { text: string }[] }
  return body.content.map(b => b.text).join('')
}

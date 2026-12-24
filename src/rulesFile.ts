/**
 * The person's rules as one portable file: what the app, the engine and the MCP server all read.
 *
 *   { "format": "lyra-rules", "version": 1, "rules": { "minFocusMin": 90, "focusDays": [2, 4], ... } }
 *
 * - An exported file states every rule, defaults included, so it means the same on another device
 *   even if the defaults change later. `focusDays: []` means every day.
 * - A file written by hand may state only some rules; the others are left as they are.
 * - Importing is all or nothing: a rule that cannot be read refuses the whole file and names the
 *   field, because a protection that silently went missing is worse than an error. Fields this
 *   version does not know are skipped and named.
 * - It holds rules only. Titles, people, decisions and learned state are never in it.
 */

import { cleanPersonRules, getPersonRuleOverrides, setPersonRules } from './personRules'
import { DEFAULT_WHAT_IF_RULES, type WhatIfRules } from './whatIf'

export const RULES_FILE_FORMAT = 'lyra-rules'
export const RULES_FILE_VERSION = 1
const MAX_FILE_CHARS = 20_000

export interface RulesFile {
  format: typeof RULES_FILE_FORMAT
  version: number
  rules: WhatIfRules
}

const TIME = { type: 'string', pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' } as const
const MINUTES = { type: 'number', minimum: 0, maximum: 1440 } as const
const DAY = { type: 'integer', minimum: 0, maximum: 6 } as const

/** JSON Schema for the file, for editors and other tools. The engine validates on its own. */
export const RULES_FILE_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Lyra rules',
  type: 'object',
  required: ['format', 'version', 'rules'],
  properties: {
    format: { const: RULES_FILE_FORMAT },
    version: { const: RULES_FILE_VERSION },
    rules: {
      type: 'object',
      properties: {
        dayStart: { ...TIME, description: 'Start of the part of the day the rules look at.' },
        dayEnd: { ...TIME, description: 'End of it. Must be later than dayStart.' },
        minFocusMin: { ...MINUTES, description: 'Keep one free stretch at least this long.' },
        focusDays: {
          type: 'array',
          items: DAY,
          description: 'Days minFocusMin applies to, 0 = Sunday. Empty: every day.',
        },
        noMeetingWindows: {
          type: 'array',
          items: { type: 'object', required: ['start', 'end'], properties: { start: TIME, end: TIME } },
          description: 'No meetings inside these windows.',
        },
        maxMeetingRunMin: { ...MINUTES, description: 'Longest run of back-to-back meetings.' },
        runGapMin: { ...MINUTES, description: 'Meetings closer than this count as one run.' },
        workDays: { type: 'array', items: DAY, minItems: 1, description: 'Days worked, 0 = Sunday.' },
      },
    },
  },
} as const

const FIELDS = Object.keys(RULES_FILE_SCHEMA.properties.rules.properties) as Array<keyof WhatIfRules>

export type RulesFileProblem =
  /** Not JSON, too long, or not an object. */
  | 'unreadable'
  /** Another kind of file. */
  | 'wrong-format'
  /** Written by a later version of Lyra. */
  | 'newer-version'
  /** At least one rule has a value that makes no sense; see `fields`. */
  | 'invalid-rules'

export type RulesFileResult =
  | { ok: true; rules: Partial<WhatIfRules>; unknown: string[] }
  | { ok: false; problem: RulesFileProblem; fields: string[] }

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const refuse = (problem: RulesFileProblem, fields: string[] = []): RulesFileResult => ({
  ok: false,
  problem,
  fields,
})

/** The rules in force now, as a file. */
export function exportRulesFile(): RulesFile {
  const rules = { ...DEFAULT_WHAT_IF_RULES, focusDays: [], ...getPersonRuleOverrides() }
  // A copy, so that editing the result never reaches the shared defaults.
  return {
    format: RULES_FILE_FORMAT,
    version: RULES_FILE_VERSION,
    rules: JSON.parse(JSON.stringify(rules)) as WhatIfRules,
  }
}

/**
 * Reads a rules file (its text, or the parsed JSON) and changes nothing. A bare object of rules,
 * without `format` and `version`, is read as version 1. Never throws.
 */
export function parseRulesFile(input: unknown): RulesFileResult {
  let data = input
  if (typeof input === 'string') {
    if (input.length > MAX_FILE_CHARS) return refuse('unreadable')
    try {
      data = JSON.parse(input)
    } catch {
      return refuse('unreadable')
    }
  }
  if (!isObject(data)) return refuse('unreadable')

  let raw: unknown = data
  if ('format' in data || 'version' in data || 'rules' in data) {
    if (data.format !== RULES_FILE_FORMAT) return refuse('wrong-format')
    const version = data.version
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1)
      return refuse('wrong-format')
    if (version > RULES_FILE_VERSION) return refuse('newer-version')
    raw = data.rules
  }
  if (!isObject(raw)) return refuse('unreadable')

  const stated = raw
  const rules = cleanPersonRules(stated)
  const everyDay = Array.isArray(stated.focusDays) && stated.focusDays.length === 0
  if (everyDay) rules.focusDays = []
  const invalid = FIELDS.filter(f => f in stated && !(f in rules))
  if (invalid.length > 0) return refuse('invalid-rules', invalid)
  return { ok: true, rules, unknown: Object.keys(stated).filter(k => !(FIELDS as string[]).includes(k)) }
}

/**
 * Makes the rules in a file the person's own. Call it only when the person chose the file. Each
 * change goes to the same log as any other, so it can be moved back.
 */
export function importRulesFile(input: unknown, now: number = Date.now()): RulesFileResult {
  const parsed = parseRulesFile(input)
  if (!parsed.ok) return parsed
  // A file that states only one end of the day has to fit the other end already in force.
  const day = { ...DEFAULT_WHAT_IF_RULES, ...getPersonRuleOverrides(), ...parsed.rules }
  if (day.dayStart >= day.dayEnd) {
    return refuse(
      'invalid-rules',
      (['dayStart', 'dayEnd'] as const).filter(f => f in parsed.rules),
    )
  }
  setPersonRules(parsed.rules, 'import', now)
  return parsed
}

import { HOLDOUT } from './holdout'
import { HOLDOUT2 } from './holdout2'
import { HOLDOUT3 } from './holdout3'
import { HOLDOUT4 } from './holdout4'
import { describe, expect, it } from 'vitest'
import { classifyCorpus, summarize } from './evaluate'

/* eslint-disable no-console -- the report is the point of this test when EVAL_REPORT is set */
declare const process: { env: Record<string, string | undefined> }

const report = summarize(classifyCorpus())

/**
 * Titles the classifier still gets wrong, on purpose left visible. Fixing one
 * means removing it here; a new entry means a regression.
 */
const KNOWN_MISSES = [
  'Family dinner', // "dinner" (social) and "family" (personal) tie
  'Interview the interviewers (calibration)', // keyword "interview" outweighs the context
  'Legal team lunch', // "legal" (high-stakes) ties with "lunch" (social)
  'Flight safety training', // "flight" says travel; the whole phrase does not
]

describe('classifier on the labelled corpus (hand-written titles, see corpus.ts)', () => {
  it('prints the report when EVAL_REPORT is set', () => {
    if (!process.env.EVAL_REPORT) return
    const pct = (n: number) => `${(n * 100).toFixed(0)}%`
    console.log(
      `\naccuracy ${pct(report.accuracy)} (${report.correct}/${report.total}), confident mistakes ${report.confidentMistakes.length}`,
    )
    console.table(
      Object.fromEntries(
        Object.entries(report.perClass).map(([k, v]) => [
          k,
          { precision: pct(v.precision), recall: pct(v.recall), support: v.support },
        ]),
      ),
    )
    console.table(
      Object.fromEntries(
        Object.entries(report.perLanguage).map(([k, v]) => [
          k,
          { accuracy: pct(v.accuracy), support: v.support },
        ]),
      ),
    )
    for (const m of report.mistakes) {
      console.log(`  ${m.confidence ?? '-'}\t${m.row[0]}  expected ${m.row[3]}, got ${m.got}`)
    }
  })

  it('only misses the titles listed as known misses', () => {
    expect(report.mistakes.map(m => m.row[0]).sort()).toEqual([...KNOWN_MISSES].sort())
  })

  it('does not leave a well-represented language behind', () => {
    for (const [lang, v] of Object.entries(report.perLanguage)) {
      if (v.support >= 10) expect(v.accuracy, lang).toBeGreaterThanOrEqual(0.9)
    }
  })

  it('keeps accuracy at or above 95%', () => {
    expect(report.accuracy).toBeGreaterThanOrEqual(0.95)
  })

  it('never states a mistake with high confidence more than the known cases', () => {
    expect(report.confidentMistakes.length).toBeLessThanOrEqual(3)
  })

  it('classifies a solo, long, early event by its title first', () => {
    const flight = classifyCorpus([['Flight to NYC', 0, '07:00-15:00', 'travel']])[0]
    expect(flight.got).toBe('travel')
  })

  it('does not call a structural guess high-confidence', () => {
    // No keyword anywhere: solo, 2h, morning looks like deep work, but only as an assumption.
    const guess = classifyCorpus([['Zorp', 0, '09:00-11:00', 'deep-work']])[0]
    expect(guess.confidence).toBe('medium')
  })

  it('does not call a keywordless two-person event a meeting', () => {
    // A lesson, a clinic visit or a pet-grooming slot booked by a partner:
    // nothing in the title, two people on the invite.
    const [pair] = classifyCorpus([['Zorp', 2, '14:00-15:00', 'personal']])
    expect(pair.got).toBeNull()
  })

  it('still calls a keywordless group event collaborative, as an assumption', () => {
    const [group] = classifyCorpus([['Zorp', 5, '14:00-15:00', 'collaborative']])
    expect(group.got).toBe('collaborative')
    expect(group.confidence).toBe('medium')
  })

  it('does not state a tie between two titled classes as high confidence', () => {
    // "family" says personal and "dinner" says social, with the same weight.
    const [tie] = classifyCorpus([['Family dinner', 0, '19:00-21:00', 'social']])
    expect(tie.confidence).not.toBe('high')
  })

  it('matches keywords typed without accents', () => {
    const [accented] = classifyCorpus([['Reunião com investidores', 5, '16:00-17:00', 'high-stakes']])
    const [plain] = classifyCorpus([['Reuniao com investidores', 5, '16:00-17:00', 'high-stakes']])
    expect(plain.got).toBe(accented.got)
    expect(plain.confidence).toBe(accented.confidence)
  })

  it('keeps a titled two-person event collaborative', () => {
    const [one] = classifyCorpus([['Weekly sync', 2, '14:00-14:30', 'collaborative']])
    expect(one.got).toBe('collaborative')
  })
})

/**
 * Hold-out sets (holdout*.ts): titles written without tuning the keyword lists
 * to them. Each entry pins the numbers recorded when the batch was last
 * measured. They are ratchets, not goals: tighten them when the classifier
 * improves, and never loosen them to make a change pass. Do not tune keywords
 * against these rows; write a new batch instead (see README for the history,
 * including which batches are burned).
 */
const HOLDOUTS = [
  { name: 'batch 1', rows: HOLDOUT, correct: 51, wrongClass: 21, confident: 7 },
  { name: 'batch 2', rows: HOLDOUT2, correct: 25, wrongClass: 24, confident: 7 },
  { name: 'batch 3', rows: HOLDOUT3, correct: 31, wrongClass: 16, confident: 7 },
  { name: 'batch 4', rows: HOLDOUT4, correct: 43, wrongClass: 21, confident: 7 },
] as const

describe.each(HOLDOUTS)('classifier on hold-out $name (titles nobody tuned for)', hold => {
  const result = summarize(classifyCorpus(hold.rows))

  it('prints the report when EVAL_REPORT is set', () => {
    if (!process.env.EVAL_REPORT) return
    const pct = (n: number) => `${(n * 100).toFixed(0)}%`
    console.log(
      `\n${hold.name}: accuracy ${pct(result.accuracy)} (${result.correct}/${result.total}), wrong class ${result.wrongClass.length}, unclassified ${result.unclassified.length}, confident mistakes ${result.confidentMistakes.length}`,
    )
    console.table(
      Object.fromEntries(
        Object.entries(result.perClass).map(([k, v]) => [
          k,
          { precision: pct(v.precision), recall: pct(v.recall), support: v.support },
        ]),
      ),
    )
    for (const m of result.mistakes) {
      console.log(`  ${m.confidence ?? '-'}\t${m.row[0]}  expected ${m.row[3]}, got ${m.got}`)
    }
  })

  it('does not get worse than the recorded baseline', () => {
    expect(result.correct).toBeGreaterThanOrEqual(hold.correct)
    expect(result.wrongClass.length).toBeLessThanOrEqual(hold.wrongClass)
    expect(result.confidentMistakes.length).toBeLessThanOrEqual(hold.confident)
  })
})

describe('circumstance-only guesses (no keyword in the title)', () => {
  const guess = (title: string, attendees: number, time: string) =>
    classifyCorpus([[title, attendees, time, 'deep-work']])[0].got

  it('calls a long solo block deep work', () => {
    expect(guess('Zxqv', 0, '09:00-12:00')).toBe('deep-work')
  })

  it('leaves a short solo event unclassified instead of calling it deep work', () => {
    expect(guess('Zxqv', 0, '07:30-08:30')).toBeNull()
    expect(guess('Zxqv', 0, '16:30-17:00')).toBeNull()
  })

  it('still calls a group of three or more a meeting', () => {
    expect(guess('Zxqv', 5, '14:00-15:00')).toBe('collaborative')
  })

  it('leaves a pair unclassified', () => {
    expect(guess('Zxqv', 2, '14:00-15:00')).toBeNull()
  })
})

describe('high-stakes needs people or the working day, not only a word', () => {
  const guess = (title: string, attendees: number, time: string) =>
    classifyCorpus([[title, attendees, time, 'deep-work']])[0]

  it('does not call a solo evening board game high-stakes', () => {
    expect(guess('Bring a board game', 0, '19:00-21:00').got).not.toBe('high-stakes')
  })

  it('still calls a board meeting high-stakes with people, in the evening', () => {
    expect(guess('Board meeting', 6, '19:00-21:00').got).toBe('high-stakes')
  })

  it('still calls a solo board meeting high-stakes inside the working day', () => {
    expect(guess('Board meeting', 0, '10:00-11:00').got).toBe('high-stakes')
  })

  it('does not hand the title to another class when the other class has no title evidence', () => {
    expect(guess('Board meeting', 0, '07:00-08:00').got).not.toBe('high-stakes')
  })
})

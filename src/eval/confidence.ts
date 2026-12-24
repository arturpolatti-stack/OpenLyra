/**
 * Is the confidence the classifier states one the person can lean on?
 *
 * For every answer, what it was based on (`signals[0]`: the title, the guest count, the length) and how
 * sure it said it was, against how often it was right. Silence is counted apart: it is never wrong.
 *
 * This only measures; it changes nothing. The hold-out batches have been read, so the numbers are a
 * regression guard, not a fresh estimate (see README, "Model classification: the bar").
 */

import { preScanWeek } from '../calendarPreScan'
import { classifyEvent } from '../eventInference'
import type { CorpusRow } from './corpus'
import { toEvent } from './evaluate'

export interface CalibrationCell {
  /** What the answer was based on, e.g. `title` or `attendees`. */
  basis: string
  confidence: 'high' | 'medium'
  answered: number
  right: number
}

export interface CalibrationReport {
  total: number
  silent: number
  cells: CalibrationCell[]
}

export function accuracyOf(cells: readonly CalibrationCell[]): number {
  const answered = cells.reduce((n, c) => n + c.answered, 0)
  return answered === 0 ? 0 : cells.reduce((n, c) => n + c.right, 0) / answered
}

export function calibrate(rows: readonly CorpusRow[]): CalibrationReport {
  const events = rows.map(toEvent)
  const scanned = new Map(preScanWeek(events).events.map(e => [e.eventId, e]))
  const cells = new Map<string, CalibrationCell>()
  let silent = 0
  rows.forEach((row, i) => {
    const nature = classifyEvent({
      ...events[i],
      normalizedTitle: scanned.get(events[i].id)?.normalizedTitle,
    })
    if (!nature || nature.confidence === 'low') {
      silent++
      return
    }
    const basis = nature.signals[0].split(':')[0]
    const key = `${basis}|${nature.confidence}`
    const cell = cells.get(key) ?? { basis, confidence: nature.confidence, answered: 0, right: 0 }
    cell.answered++
    if (nature.class === row[3]) cell.right++
    cells.set(key, cell)
  })
  return {
    total: rows.length,
    silent,
    cells: [...cells.values()].sort((a, b) => b.answered - a.answered),
  }
}

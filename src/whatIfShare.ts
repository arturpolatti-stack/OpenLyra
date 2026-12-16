/**
 * What an outside assistant may be told about a `compareSlots` result.
 *
 * The full result carries titles of other events, event ids, alert text and which
 * rule broke: the reasons behind a block, which are the person's. The assistant
 * only needs enough to negotiate a time, so this builds a new object from an
 * allow-list of fields, never by deleting fields from the result. A field added
 * to `Impact` later therefore stays private until someone adds it here on purpose.
 *
 * Each slot gets one of three words and a number:
 *   free     nothing in the person's rules or alerts gets worse
 *   costs    it works, at a price the person has to weigh
 *   blocked  it overlaps something fixed; do not propose it
 * `focusLostMin` is how many minutes the day's longest free stretch shrinks.
 */

import type { Comparison, Impact, Slot } from './whatIf'

export type ShareableStatus = 'free' | 'costs' | 'blocked'

export interface ShareableSlot {
  date: string
  /** Only for a slot that runs past midnight: the next day. */
  endDate?: string
  startTime: string
  endTime: string
  status: ShareableStatus
  focusLostMin: number
}

export interface ShareableComparison {
  /** Best first, every slot that was asked about. */
  slots: ShareableSlot[]
  /** The first slot with status "free", or null: then the honest answer is that nothing fits cleanly. */
  best: ShareableSlot | null
  /**
   * Always false. Seeing this result is never permission to book or move
   * anything; the person approves any exception themselves.
   */
  mayBook: false
}

const STATUS: Record<Impact['verdict'], ShareableStatus> = {
  clean: 'free',
  costly: 'costs',
  blocked: 'blocked',
}

function pick(slot: Slot): Pick<Slot, 'date' | 'endDate' | 'startTime' | 'endTime'> {
  return {
    date: slot.date,
    ...(slot.endDate ? { endDate: slot.endDate } : {}),
    startTime: slot.startTime,
    endTime: slot.endTime,
  }
}

export function toShareableSlot(impact: Impact): ShareableSlot {
  return {
    ...pick(impact.slot),
    status: STATUS[impact.verdict],
    focusLostMin: impact.cost.lostFocusMin,
  }
}

export function toShareable(comparison: Comparison): ShareableComparison {
  const slots = comparison.ranked.map(toShareableSlot)
  return {
    slots,
    best: comparison.best ? toShareableSlot(comparison.best) : null,
    mayBook: false,
  }
}

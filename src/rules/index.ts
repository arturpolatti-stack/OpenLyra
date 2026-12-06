/**
 * The rule set. Each rule is a pure function returning at most one Flag.
 */

import { checkOvercommitment } from './overcommitment'
import { checkFragmentation } from './fragmentation'
import { checkInsufficientRecovery } from './insufficientRecovery'
import { checkImpossibleTransition } from './impossibleTransition'
import { checkMeetingSaturation } from './meetingSaturation'
import { checkLateDaySpill } from './lateDaySpill'
import { checkStackedStakes } from './stackedStakes'
import { checkFalseSlack } from './falseSlack'
import { checkProtectedWorkCollapse } from './protectedWorkCollapse'
import { checkDeceptiveSafety } from './deceptiveSafety'
import { checkBadWeekShape } from './badWeekShape'
import type { CalendarEvent, Flag } from '../types'
import type { RuleContext } from './context'

export type DayRule = (events: CalendarEvent[], date: string, ctx: RuleContext) => Flag | null

/** Day-level rules, in evaluation order. */
export const DAY_RULES: DayRule[] = [
  checkOvercommitment,
  checkFragmentation,
  checkInsufficientRecovery,
  checkImpossibleTransition,
  checkMeetingSaturation,
  checkLateDaySpill,
  checkStackedStakes,
  checkFalseSlack,
  checkProtectedWorkCollapse,
  checkDeceptiveSafety,
]

export { checkBadWeekShape }
export type { RuleContext }

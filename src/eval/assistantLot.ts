/**
 * The lot: the cases the assistant test is scored on, written by the owner.
 *
 * Each case is a week, a few times someone proposes for a new meeting, and the time you would
 * actually have accepted (or none). You are the ground truth, so a case only counts if you wrote
 * the answer before looking at what Lyra or an assistant says. Include the cases where the right
 * answer is "none": that is where an eager assistant goes wrong.
 *
 *   {
 *     id: 'L01',
 *     why: 'one sentence: what this case tests',
 *     events: [                                   // [day, start, end, title, people, 'fixed']
 *       ['wed', '09:00', '10:00', 'Team sync', 3],   // people: everyone invited, you included (default 1)
 *       ['thu', '10:00', '11:00', 'Board review', 5, 'fixed'],   // 'fixed': it cannot move
 *     ],
 *     slots: [['wed', '11:00', '11:30'], ['fri', '10:00', '10:30']],   // [day, start, end]
 *     expected: 2,                                // the time you would accept, from 1; or null for none
 *     rules: { minFocusMin: 90 },                 // optional: this case's own rules
 *   }
 *
 * Days are mon to fri of one week. Use realistic titles, not real names or companies.
 * Once a case's result has been read, do not change the rules, the prompt or Lyra to fix it.
 * Add new cases instead.
 */

import type { LotCase } from './assistantTest'

export const ASSISTANT_LOT: LotCase[] = []

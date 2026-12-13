/**
 * Hold-out batch 5: 100 synthetic titles (no names, companies or places) in 10
 * classes, supplied by the project owner together with their labels. The
 * classifier was NOT changed after seeing it, so the first-run score recorded in
 * `classifier.eval.test.ts` is an honest baseline. It stays one only until its
 * misses are read to decide a change.
 *
 * The labels are the owner's 10 classes, not the engine's 8 (`EVENT_CLASSES`).
 * Five of them have an engine class with the same meaning and are scored; the
 * other five have none and are only reported as a distribution. The mapping was
 * fixed before the engine was run. See "Batch 5" in README.md.
 *
 * The file has titles only: no attendee count and no time, so every title is run
 * with 0 attendees at 10:00-11:00.
 *
 * Row: [id, title, label].
 */

import type { EventClass } from '../types'

export type Batch5Row = readonly [id: string, title: string, label: string]

/** Labels that have an engine class of the same meaning; these are scored. */
export const BATCH5_SCORED: Readonly<Record<string, EventClass>> = {
  travel: 'travel',
  social: 'social',
  focus: 'deep-work',
  rest: 'recovery',
  personal: 'personal',
}

/** Labels with no engine class of that meaning; reported, never scored. */
export const BATCH5_UNSCORED = ['fitness', 'health', 'food', 'family', 'work'] as const

export const HOLDOUT5: readonly Batch5Row[] = [
  ['L5-001', 'Drive back (weather permitting)', 'travel'],
  ['L5-002', 'school pickup — gate closes early', 'family'],
  ['L5-003', 'no plans please', 'rest'],
  ['L5-004', 'Strength class (bring a towel)', 'fitness'],
  ['L5-005', 'film night + vote on the film', 'social'],
  ['L5-006', 'treino de saque', 'fitness'],
  ['L5-007', 'Rowing intervals', 'fitness'],
  ['L5-008', 'Physio — check range of motion', 'health'],
  ['L5-009', 'Figure out why the export keeps breaking', 'work'],
  ['L5-010', 'Pick up prescription', 'health'],
  ['L5-011', "Renew driver's license", 'personal'],
  ['L5-012', 'Pool lanes before work', 'fitness'],
  ['L5-013', "buffer / don't fill", 'rest'],
  ['L5-014', 'No school — need backup', 'family'],
  ['L5-015', 'Restorative yoga', 'fitness'],
  ['L5-016', 'New starter walkthrough', 'work'],
  ['L5-017', 'first session with therapist', 'health'],
  ['L5-018', 'Solo pass on the messy spreadsheet', 'focus'],
  ['L5-019', 'Dinner club — my turn to cook', 'social'],
  ['L5-020', 'airport pickup, check arrivals', 'travel'],
  ['L5-021', 'Write the first draft, no calls', 'focus'],
  ['L5-022', 'quiet hour', 'rest'],
  ['L5-023', "bike indoors if it's raining", 'fitness'],
  ['L5-024', 'edit photos for the book', 'focus'],
  ['L5-025', 'Bake bread to take tomorrow', 'food'],
  ['L5-026', 'Quick bite between appointments', 'food'],
  ['L5-027', 'lunch (held)', 'food'],
  ['L5-028', 'siesta if the morning runs long', 'rest'],
  ['L5-029', 'early night', 'rest'],
  ['L5-030', "defrost tonight's sauce", 'food'],
  ['L5-031', 'Read for fun', 'rest'],
  ['L5-032', 'Bedtime stories / my turn', 'family'],
  ['L5-033', 'Sound check for the school concert', 'family'],
  ['L5-034', 'Drop the keys at the rental desk', 'travel'],
  ['L5-035', 'blood draw (fasting)', 'health'],
  ['L5-036', 'Check the leaking tap with the plumber', 'personal'],
  ['L5-037', 'Dental cleaning + ask about sensitivity', 'health'],
  ['L5-038', 'Train home, change halfway', 'travel'],
  ['L5-039', 'sit with grandpa while everyone is out', 'family'],
  ['L5-040', 'Talk through the contract redlines', 'work'],
  ['L5-041', 'boarding starts early', 'travel'],
  ['L5-042', "Read before tomorrow's panel", 'focus'],
  ['L5-043', 'Check the prototype on a small screen', 'work'],
  ['L5-044', 'taste the two fillings', 'food'],
  ['L5-045', 'trocar o curativo', 'health'],
  ['L5-046', 'heads down on the budget', 'focus'],
  ['L5-047', 'Second-round interview', 'work'],
  ['L5-048', 'Car to the ferry', 'travel'],
  ['L5-049', 'Pick up the dog after grooming', 'family'],
  ['L5-050', 'Talk over test results', 'health'],
  ['L5-051', 'Bus leaves at :20', 'travel'],
  ['L5-052', 'enviar comprovante', 'personal'],
  ['L5-053', 'farewell, no speeches', 'social'],
  ['L5-054', 'Quarterly numbers with finance', 'work'],
  ['L5-055', 'coffee before the next call', 'food'],
  ['L5-056', "outline next week's lesson", 'focus'],
  ['L5-057', 'Meal prep for the freezer', 'food'],
  ['L5-058', 'deep work — keep clear', 'focus'],
  ['L5-059', 'Return parcel before pickup closes', 'personal'],
  ['L5-060', 'Walk around the block x3', 'fitness'],
  ['L5-061', 'Nothing after the overnight shift', 'rest'],
  ['L5-062', 'cancel trial before it renews', 'personal'],
  ['L5-063', 'coffee and a catch-up', 'social'],
  ['L5-064', 'Stretch after the long drive', 'fitness'],
  ['L5-065', 'no meetings until the slides exist', 'focus'],
  ['L5-066', 'routine scan', 'health'],
  ['L5-067', 'Practice spelling words together', 'family'],
  ['L5-068', 'handover before the weekend', 'work'],
  ['L5-069', 'Call home to plan the holidays', 'family'],
  ['L5-070', 'Proof the dough', 'food'],
  ['L5-071', 'Drop off clothes for repair', 'personal'],
  ['L5-072', 'final read before this goes out', 'work'],
  ['L5-073', 'breakfast, not at the desk', 'food'],
  ['L5-074', 'Parent-teacher check-in', 'family'],
  ['L5-075', 'Sign the lease amendment', 'personal'],
  ['L5-076', 'Vaccination booster', 'health'],
  ['L5-077', 'walk from terminal to station', 'travel'],
  ['L5-078', 'meter reading', 'personal'],
  ['L5-079', 'Make the figures tell the story', 'focus'],
  ['L5-080', 'Get to the station before rush hour', 'travel'],
  ['L5-081', 'Bring a board game', 'social'],
  ['L5-082', 'Retro (bring one awkward thing)', 'work'],
  ['L5-083', 'easy 5k, no pace target', 'fitness'],
  ['L5-084', 'eye follow-up', 'health'],
  ['L5-085', 'Finish the form without interruptions', 'focus'],
  ['L5-086', 'quick sync re: the thing', 'work'],
  ['L5-087', 'Pick up the resized ring', 'personal'],
  ['L5-088', 'reset between calls', 'rest'],
  ['L5-089', 'Bring snacks for the school trip', 'family'],
  ['L5-090', 'pastel depois do jogo', 'social'],
  ['L5-091', 'Call about that duplicate charge', 'personal'],
  ['L5-092', 'Birthday drinks (skip the cake)', 'social'],
  ['L5-093', 'Block to get outside and breathe', 'rest'],
  ['L5-094', 'ceramics class with friends', 'social'],
  ['L5-095', 'Leave extra time for security', 'travel'],
  ['L5-096', 'dinner with the old crew', 'social'],
  ['L5-097', 'leg day, short version', 'fitness'],
  ['L5-098', 'Pick up the cake order', 'food'],
  ['L5-099', 'put the phone away', 'rest'],
  ['L5-100', 'watch the final together', 'social'],
]

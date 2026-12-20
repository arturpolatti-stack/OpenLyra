import type { HistoryEntry } from '../components'

/**
 * A few earlier weeks, so the history and the trust screen have something to
 * show. They are samples, not engine output: what you do in this tab is
 * added on top, and the trust level counts both.
 */
export const SAMPLE_HISTORY: HistoryEntry[] = [
  {
    id: 'h1',
    date: '2026-06-11',
    headline: 'Straight from the airport',
    action: 'Pushed the 1:1 by 30 minutes',
    outcome: 'acted',
  },
  {
    id: 'h2',
    date: '2026-06-10',
    headline: 'Five meetings in a row',
    action: 'Cut the vendor review to 30 min',
    outcome: 'acted',
  },
  {
    id: 'h3',
    date: '2026-06-05',
    headline: 'A late call after a full day',
    action: 'Kept the 19:00 call',
    outcome: 'dismissed',
  },
  {
    id: 'h4',
    date: '2026-06-04',
    headline: 'Gaps too short to use',
    action: 'Joined two gaps into one hour',
    outcome: 'acted',
  },
  {
    id: 'h5',
    date: '2026-06-03',
    headline: 'An 11-hour day',
    action: 'You said it was lighter than it looked',
    outcome: 'wrong',
  },
  {
    id: 'h6',
    date: '2026-05-29',
    headline: 'No buffer after travel',
    action: 'Held 30 min after the flight',
    outcome: 'acted',
  },
  {
    id: 'h7',
    date: '2026-05-28',
    headline: 'Two reviews back to back',
    action: 'Moved the second one to Friday',
    outcome: 'acted',
  },
  {
    id: 'h8',
    date: '2026-05-27',
    headline: 'Focus after four hours of meetings',
    action: 'Moved focus to the morning',
    outcome: 'acted',
  },
  {
    id: 'h9',
    date: '2026-05-21',
    headline: 'A client call where lunch should end',
    action: 'Ended lunch at 13:30',
    outcome: 'acted',
  },
]

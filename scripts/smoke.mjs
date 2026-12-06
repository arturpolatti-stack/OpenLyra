// Imports the built package the way a consumer would and runs one analysis.
import { analyzeWeek, EN_COPY, PT_BR_COPY } from '../dist/index.js'

const events = ['09:00', '11:00', '13:00', '15:00'].map((startTime, i) => ({
  id: `e${i}`,
  title: 'Client presentation',
  date: '2026-06-01',
  startTime,
  endTime: `${String(Number(startTime.slice(0, 2)) + 2).padStart(2, '0')}:00`,
  location: null,
  attendees: ['a@example.com', 'b@example.com'],
}))

const en = analyzeWeek(events)
const pt = analyzeWeek(events, { copy: PT_BR_COPY })
if (!en.insight.headline || en.insight.headline === pt.insight.headline)
  throw new Error('smoke: unexpected insight')
if (!EN_COPY.dayLabel) throw new Error('smoke: missing EN_COPY')
console.log('smoke ok:', en.insight.ruleId, '|', en.insight.headline)

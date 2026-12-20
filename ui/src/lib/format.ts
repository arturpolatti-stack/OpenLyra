const at = (date: string) => new Date(date + 'T12:00:00')

/** "Thursday" */
export function weekday(date: string): string {
  if (!date) return ''
  return at(date).toLocaleDateString('en-US', { weekday: 'long' })
}

/** "Thu" */
export function weekdayShort(date: string): string {
  if (!date) return ''
  return at(date).toLocaleDateString('en-US', { weekday: 'short' })
}

/** "Thursday, 17 July", as the date line above an insight reads. */
export function longDate(date: string): string {
  if (!date) return ''
  const d = at(date)
  return `${weekday(date)}, ${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })}`
}

/** "Thu 17 Jul" */
export function shortDate(date: string): string {
  if (!date) return ''
  const d = at(date)
  return `${weekdayShort(date)} ${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'short' })}`
}

/** "17" */
export function dayOfMonth(date: string): number {
  return at(date).getDate()
}

/** "July" */
export function monthName(date: string): string {
  return at(date).toLocaleDateString('en-GB', { month: 'long' })
}

/** The Monday of the week a date falls in, as YYYY-MM-DD. */
export function mondayOf(date: string): string {
  const d = at(date)
  const back = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - back)
  return iso(d)
}

/** The date `n` days after `date`, as YYYY-MM-DD. */
export function addDays(date: string, n: number): string {
  const d = at(date)
  d.setDate(d.getDate() + n)
  return iso(d)
}

function iso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** "One", "Two" … for counts that open a sentence; digits from eleven on. */
export function countWord(n: number): string {
  const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
  return words[n] ?? String(n)
}

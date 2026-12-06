export function weekday(date: string): string {
  if (!date) return ''
  return new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })
}

export function shortDate(date: string): string {
  if (!date) return ''
  return new Date(date + 'T12:00:00').toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  })
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

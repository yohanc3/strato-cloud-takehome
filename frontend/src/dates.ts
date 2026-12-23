export const PASSWORD_LIMIT_DAYS = 365
export const INACTIVE_AFTER_DAYS = 90
export const DAY_MS = 86_400_000

// Round the current time down to 00:00 UTC today, in milliseconds since the Unix epoch.
export function todayUTC(): number {
  return Math.floor(Date.now() / DAY_MS) * DAY_MS
}

export function daysSince(date: string, today: number): number {
  return (today - Date.parse(date)) / DAY_MS
}

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatDate(date: string | number): string {
  return dateFormat.format(new Date(date)).replace(',', '')
}

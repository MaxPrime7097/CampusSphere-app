export interface StreakDayCell {
  dateStr: string
  date: Date
  count: number
}

export interface StreakMonthLabel {
  label: string
  colIndex: number
}

/** Formats a Date into local YYYY-MM-DD without UTC timezone shift. */
export function formatLocalDateKey(date: Date): string {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/** Builds a 14-week (98-day) activity grid ending on referenceDate in local calendar days. */
export function buildActivityStreakGrid(
  activityGrid: Record<string, number> | undefined | null,
  localeCode: string = 'fr-FR',
  referenceDate: Date = new Date(),
): { weeks: StreakDayCell[][]; monthLabels: StreakMonthLabel[] } {
  const totalDays = 14 * 7
  const today = new Date(referenceDate)
  today.setHours(0, 0, 0, 0)

  const days: StreakDayCell[] = []
  for (let i = totalDays - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const dateStr = formatLocalDateKey(d)
    const count = activityGrid?.[dateStr] || 0
    days.push({ dateStr, date: d, count })
  }

  const weeks: StreakDayCell[][] = []
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7))
  }

  const monthLabels: StreakMonthLabel[] = []
  let lastMonth = -1
  weeks.forEach((week, wIdx) => {
    const firstDay = week[0]?.date
    if (firstDay && firstDay.getMonth() !== lastMonth) {
      lastMonth = firstDay.getMonth()
      monthLabels.push({
        label: firstDay.toLocaleDateString(localeCode, { month: 'short' }),
        colIndex: wIdx,
      })
    }
  })

  return { weeks, monthLabels }
}

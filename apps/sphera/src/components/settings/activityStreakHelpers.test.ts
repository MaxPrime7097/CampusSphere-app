import { describe, expect, it } from 'vitest'
import { buildActivityStreakGrid, formatLocalDateKey } from './activityStreakHelpers'

describe('activityStreakHelpers', () => {
  it('formats local calendar dates without UTC off-by-one shifts', () => {
    const earlyMorning = new Date(2026, 10, 30, 0, 5, 0) // Nov 30, 2026 00:05 local time
    expect(formatLocalDateKey(earlyMorning)).toBe('2026-11-30')
  })

  it('builds 14 weeks (98 days) ending on referenceDate, maps activity counts, and tracks month headers', () => {
    const refDate = new Date(2026, 10, 30, 23, 30, 0) // Nov 30, 2026
    const { weeks, monthLabels } = buildActivityStreakGrid(
      {
        '2026-11-30': 4,
        '2026-11-01': 2,
      },
      'en-US',
      refDate,
    )

    expect(weeks).toHaveLength(14)
    expect(weeks.every(w => w.length === 7)).toBe(true)

    const allDays = weeks.flat()
    expect(allDays).toHaveLength(98)
    expect(allDays[allDays.length - 1]?.dateStr).toBe('2026-11-30')
    expect(allDays[allDays.length - 1]?.count).toBe(4)

    const nov1 = allDays.find(d => d.dateStr === '2026-11-01')
    expect(nov1?.count).toBe(2)

    expect(monthLabels.length).toBeGreaterThanOrEqual(3)
    expect(monthLabels.map(m => m.label)).toContain('Nov')
  })
})

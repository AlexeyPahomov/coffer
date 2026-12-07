import { describe, expect, it } from 'vitest'

import { hasLinkedForecastPlans } from './hasLinkedForecastPlans'

describe('hasLinkedForecastPlans', () => {
  const trip = {
    id: 'trip-plan',
    event_id: 'trip',
    status: 'RESERVED',
    period_month: '2027-01',
  } as const

  it('требует события только для горизонта, в который попадает связанный план', () => {
    expect(hasLinkedForecastPlans([trip], '2026-12', '2026-12')).toBe(false)
    expect(hasLinkedForecastPlans([trip], '2026-12', '2027-01')).toBe(true)
    expect(hasLinkedForecastPlans([trip], '2027-02', '2027-03')).toBe(false)
  })

  it('игнорирует траты без события, завершённые и отменённые планы', () => {
    expect(
      hasLinkedForecastPlans(
        [
          { ...trip, event_id: null },
          { ...trip, status: 'COMPLETED' },
          { ...trip, status: 'CANCELLED' },
        ],
        '2026-12',
        '2027-01',
      ),
    ).toBe(false)
  })

  it('при проверке доступных средств игнорирует редактируемый план', () => {
    expect(hasLinkedForecastPlans([trip], '2026-12', '2027-01', trip.id)).toBe(false)
  })
})

import { expect, it } from 'vitest'

import type { PlannedExpense } from '@/entities/planned-expense/model/types'

import { plan } from '../eventPlan.fixture'
import { buildEventDetails } from './buildEventDetails'

it('собирает все месяцы события по датам и считает источники без отменённых и чужих планов', () => {
  const completed: PlannedExpense = {
    ...plan,
    id: 'tickets',
    period_month: '2025-12',
    planned_date: '2025-12-10',
    planned_date_end: null,
    status: 'COMPLETED',
    category_id: 'savings',
    savings_category_id: null,
    savings_amount: 0,
  }
  const reserved: PlannedExpense = {
    ...plan,
    id: 'tour',
    planned_date: '2027-01-05',
    planned_date_end: null,
    status: 'RESERVED',
    amount: 1000,
    reserved_amount: 1000,
    savings_category_id: null,
    savings_amount: 0,
  }
  const cancelled: PlannedExpense = {
    ...plan,
    id: 'taxi',
    status: 'CANCELLED',
    planned_date_end: '2027-02-02',
  }
  const details = buildEventDetails(
    'trip',
    [reserved, cancelled, { ...plan, event_id: 'other' }, plan, completed],
    new Set(['savings']),
  )
  expect(details).toEqual({
    months: [
      { period: '2025-12', plans: [completed], total: 5000 },
      { period: '2027-01', plans: [plan, reserved], total: 6000 },
    ],
    cancelled: [cancelled],
    count: 3,
    total: 11000,
    savings: 8000,
    from: '2025-12-10',
    to: '2027-01-17',
  })
})

it('после отвязки последнего плана не оставляет пустой месяц и сбрасывает суммы', () => {
  const details = buildEventDetails(
    'trip',
    [{ ...plan, event_id: null }],
    new Set(),
  )
  expect(details.months).toEqual([])
  expect(details.count).toBe(0)
  expect(details.total).toBe(0)
  expect(details.savings).toBe(0)
  expect(details.from).toBeUndefined()
})

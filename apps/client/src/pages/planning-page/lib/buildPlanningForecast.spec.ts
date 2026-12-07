import { describe, expect, it } from 'vitest'

import type { Income } from '@/entities/income/model/types'
import { filterForecastPlans } from '@/entities/planned-event/lib/filterForecastPlans'
import type { PlannedExpense } from '@/entities/planned-expense/model/types'

import { buildForecastHorizonMonths } from './buildForecastHorizonMonths'
import { buildPlanningForecast } from './buildPlanningForecast'
import { buildSavingsTrajectory } from './buildSavingsTrajectory'

function income(month: string, amount: string): Income {
  return {
    id: `inc-${month}`,
    user_id: 'user-1',
    amount,
    source: 'Расчёт',
    income_type: 'salary',
    status: 'EXPECTED',
    period_month: month,
    received_at: null,
    created_at: `${month}-01T00:00:00.000Z`,
  }
}

function poolPlan(month: string, amount: number): PlannedExpense {
  return {
    id: `plan-${month}`,
    user_id: 'user-1',
    title: 'Покупка',
    description: null,
    icon_name: 'shopping-cart',
    icon_color: 'blue',
    amount,
    reserved_amount: 0,
    planned_date: `${month}-15`,
    planned_date_end: null,
    status: 'PLANNED',
    category_id: null,
    savings_category_id: null,
    savings_amount: 0,
    event_id: null,
    budget_month_id: month,
    period_month: month,
    created_at: `${month}-01T00:00:00.000Z`,
    updated_at: `${month}-01T00:00:00.000Z`,
  }
}

describe('buildPlanningForecast', () => {
  const incomes = [income('2026-12', '25000'), income('2027-01', '25000')]
  const plannedExpenses = [poolPlan('2026-12', 15000)]

  it('месяцы разгона дают opening первого месяца, но не попадают в результат', () => {
    const forecast = buildPlanningForecast({
      months: ['2027-01'],
      leadInMonths: ['2026-12'],
      incomes,
      plannedExpenses,
      rules: [],
      initialAvailable: 6000,
    })

    expect(forecast.months.map((month) => month.month)).toEqual(['2027-01'])
    expect(forecast.months[0]).toMatchObject({
      openingBalance: 16000,
      projectedFree: 41000,
    })
    expect(forecast.metadata.monthCount).toBe(1)
  })

  it('месяц считается одинаково, выбран ли он сам или предыдущий', () => {
    const fromDecember = buildPlanningForecast({
      months: ['2026-12', '2027-01'],
      incomes,
      plannedExpenses,
      rules: [],
      initialAvailable: 6000,
    })
    const fromJanuary = buildPlanningForecast({
      months: ['2027-01'],
      leadInMonths: ['2026-12'],
      incomes,
      plannedExpenses,
      rules: [],
      initialAvailable: 6000,
    })

    expect(fromJanuary.months[0]).toEqual(fromDecember.months[1])
  })

  it('короткий горизонт совпадает с началом длинного', () => {
    const input = {
      incomes,
      plannedExpenses: [poolPlan('2026-12', 15000), poolPlan('2027-01', 40000)],
      leadInMonths: ['2026-11'],
      rules: [],
      initialAvailable: 6000,
    }
    const short = buildPlanningForecast({
      ...input,
      months: buildForecastHorizonMonths('2026-12', 3),
    })
    const long = buildPlanningForecast({
      ...input,
      months: buildForecastHorizonMonths('2026-12', 12),
    })

    expect(long.months.slice(0, short.months.length)).toEqual(short.months)
  })

  it('план с долей из накоплений списывает из пула только остаток', () => {
    const forecast = buildPlanningForecast({
      months: ['2026-12'],
      incomes,
      plannedExpenses: [
        {
          ...poolPlan('2026-12', 15000),
          savings_category_id: 'cat-savings',
          savings_amount: 10000,
        },
      ],
      rules: [],
      initialAvailable: 6000,
    })

    expect(forecast.months[0]).toMatchObject({ projectedFree: 26000 })
  })

  it('выключение события убирает его резервы, дефицит и изъятия из накоплений', () => {
    const trip = {
      id: 'trip',
      title: 'Поездка',
      icon_name: 'plane',
      icon_color: 'blue',
    }
    const tripPlans: PlannedExpense[] = [
      {
        ...poolPlan('2026-12', 60_000),
        event_id: trip.id,
        status: 'RESERVED',
        reserved_amount: 15_000,
        savings_category_id: 'savings',
        savings_amount: 20_000,
      },
      { ...poolPlan('2027-01', 70_000), event_id: trip.id },
    ]
    const standalone = { ...poolPlan('2027-01', 10_000), id: 'standalone' }
    const project = (includeInForecast: boolean) => {
      const input = {
        months: ['2026-12', '2027-01'],
        incomes: [],
        rules: [],
        plannedExpenses: filterForecastPlans(
          [...tripPlans, standalone],
          [{ ...trip, include_in_forecast: includeInForecast }],
        ),
      }

      return {
        months: buildPlanningForecast({ ...input, initialAvailable: 100_000 }).months,
        savings: buildSavingsTrajectory({
          ...input,
          initialBalance: 50_000,
          savingsCategoryIds: new Set(['savings']),
        }),
      }
    }

    const excluded = project(false)
    expect(excluded.months[0]).toMatchObject({ reserved: 0, projectedFree: 100_000 })
    expect(excluded.months[1]).toMatchObject({ projectedFree: 90_000, deficit: 0 })
    expect(excluded.savings[1].balance).toBe(50_000)

    const included = project(true)
    expect(included.months[0]).toMatchObject({ reserved: 15_000, projectedFree: 60_000 })
    expect(included.months[1]).toMatchObject({ projectedFree: -20_000, deficit: 20_000 })
    expect(included.savings[1].balance).toBe(30_000)
  })
})

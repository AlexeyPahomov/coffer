import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import {
  OutcomeHorizonSelector,
  PlanningOutcomeForecast,
  type PlanningOutcomeMonth,
} from '@/widgets/planning-outcome-forecast'

import { buildPlanningSummary } from '../lib/buildPlanningSummary'
import { PlanningSummary } from './PlanningSummary'

const hotel: PlannedExpense = {
  id: 'hotel',
  title: 'Гостиница',
  amount: 30_000,
  status: 'PLANNED',
  planned_date: '2027-01-10',
  planned_date_end: null,
  period_month: '2027-01',
  budget_month_id: 'month',
  event_id: 'trip',
  user_id: 'user',
  description: null,
  icon_name: 'gift',
  icon_color: 'blue',
  category_id: null,
  savings_category_id: null,
  savings_amount: 0,
  reserved_amount: 0,
  created_at: '',
  updated_at: '',
}
const trip = {
  id: 'trip',
  title: 'Поездка',
  icon_name: 'gift',
  icon_color: 'blue',
  include_in_forecast: false,
}
const outcomeMonths: PlanningOutcomeMonth[] = [
  {
    month: '2027-01',
    label: 'Январь',
    income: 50_000,
    projectedFree: 50_000,
    savingsBalance: 0,
    deficit: 0,
  },
]
const summary = buildPlanningSummary({
  outcomeMonths,
  plannedExpenses: [hotel],
  events: [trip],
  savingsCategoryIds: new Set(),
  initialSavingsBalance: 0,
})

function renderSummary(contentFallback?: ReactNode) {
  return renderToStaticMarkup(
    createElement(PlanningSummary, {
      summary,
      events: [trip],
      horizonControl: createElement(OutcomeHorizonSelector, {
        value: 12,
        onChange: vi.fn(),
      }),
      onOpenEvent: vi.fn(),
      onEditEvent: vi.fn(),
      onDeleteEvent: vi.fn(),
      onToggleForecast: vi.fn(),
      contentFallback,
    }),
  )
}

it('показывает исключённый план в месяце с нулевой суммой прогноза', () => {
  const html = renderSummary()

  expect(summary.total).toBe(0)
  expect(html).toContain('Планы по месяцам')
  expect(html).toMatch(
    /<li[^>]*bg-muted\/50[^>]*>[\s\S]*?Гостиница[\s\S]*?aria-label="Участие в прогнозе"/,
  )
  expect(html).not.toContain('В этом месяце предстоящих планов нет.')
})

it('сохраняет переключатели горизонта при ошибке событий', () => {
  const error = createElement('p', null, 'Ошибка загрузки событий')
  const forecast = renderToStaticMarkup(
    createElement(PlanningOutcomeForecast, {
      outcome: { horizon: 12, hasDeficit: false, months: outcomeMonths },
      onHorizonChange: vi.fn(),
      contentFallback: error,
    }),
  )
  const summaryHtml = renderSummary(error)

  for (const html of [forecast, summaryHtml]) {
    expect(html).toContain('Ошибка загрузки событий')
    expect(html.match(/role="tab"/g)).toHaveLength(3)
  }
  expect(forecast).not.toContain('Свободный пул')
  expect(summaryHtml).not.toContain('Планы по месяцам')
})

it('даёт открыть событие и отдельный план даже вне прогноза', () => {
  const html = renderSummary()
  expect(html).toContain('aria-label="Открыть событие «Поездка»"')
  expect(html).toMatch(/<button[^>]*><span[^>]*>янв · Гостиница<\/span>/)
})

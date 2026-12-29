import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import type { Category } from '@/entities/category/model/types'
import { plannedEventQueryKeys } from '@/entities/planned-event/api/plannedEventQueryKeys'
import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { TooltipProvider } from '@/shared/ui'

import { plan } from '../eventPlan.fixture'
import { EventPlanForm } from './EventPlanForm'
import { EventPlanRow } from './EventPlanRow'

const savings: Category = {
  id: 'savings',
  user_id: 'user',
  name: 'Накопления',
  type: 'savings',
  icon: 'wallet',
  icon_color: 'green',
  carry_over_policy: 'CARRY',
  created_at: '',
}

function renderRow(item: PlannedExpense) {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(
        TooltipProvider,
        null,
        createElement(EventPlanRow, {
          plan: item,
          page: { expenseCategories: [], savingsCategories: [savings] },
          onAction: vi.fn(),
        }),
      ),
    ),
  )
}

it('показывает источники в подсказке иконки без повторяющейся подписи', () => {
  const full = renderRow({ ...plan, savings_amount: plan.amount })
  expect(full).not.toContain('Из накоплений')
  expect(full).toMatch(/aria-label="Накопления 5\s000 ₽"/)
  expect(renderRow(plan)).toMatch(
    /aria-label="Накопления 3\s000 ₽ · Свободный пул 2\s000 ₽"/,
  )
})

it('ограничивает долю накоплений суммой проведённого расхода для старых планов', () => {
  const html = renderRow({ ...plan, status: 'COMPLETED', amount: 2000 })
  expect(html).toMatch(/aria-label="Накопления 2\s000 ₽"/)
  expect(html).not.toContain('Свободный пул')
})

it('при проведении показывает название один раз и блокирует отмену до ответа', () => {
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(EventPlanForm, {
        eventId: 'trip',
        action: {
          kind: 'finish',
          plan: { ...plan, status: 'RESERVED', reserved_amount: plan.amount },
        },
        isFinishing: true,
        page: {
          expenseCategories: [],
          savingsCategories: [],
          resolveAvailableFunds: vi.fn(),
        },
        onBack: vi.fn(),
      }),
    ),
  )
  expect(html.match(/Отель/g)).toHaveLength(1)
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Отмена<\/button>/)
})

it('предлагает редактирование только для планов без резерва, сохраняет действия для резерва и проведения', () => {
  expect(renderRow(plan)).toContain('Изменить план «Отель»')
  const reserved = renderRow({
    ...plan,
    status: 'RESERVED',
    reserved_amount: plan.amount,
  })
  expect(reserved).not.toContain('Изменить план')
  expect(reserved).toContain('Действия с планом «Отель»')
  expect(
    renderRow({ ...plan, status: 'COMPLETED', completed_expense_id: 'paid' }),
  ).toContain('Действия с планом')
  expect(renderRow({ ...plan, status: 'CANCELLED' })).not.toContain('<button')
})

it('открывает форму в контексте события и считает средства для месяца редактируемого плана', () => {
  const client = new QueryClient()
  const event = {
    id: 'trip',
    title: 'Отпуск',
    icon_color: 'blue',
    icon_name: 'plane',
  }
  const resolveAvailableFunds = vi.fn(() => null)
  const renderForm = (create: boolean) =>
    renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(EventPlanForm, {
          eventId: event.id,
          action: create ? { kind: 'create' } : { kind: 'edit', plan },
          page: {
            expenseCategories: [],
            savingsCategories: [],
            resolveAvailableFunds,
          },
          onBack: vi.fn(),
        }),
      ),
    )
  client.setQueryData(plannedEventQueryKeys.all, [
    { ...event, include_in_forecast: false },
  ])
  expect(renderForm(true)).toContain(
    'Трата войдёт в прогноз, когда вы включите событие.',
  )
  client.setQueryData(plannedEventQueryKeys.all, [
    { ...event, include_in_forecast: true },
  ])
  expect(renderForm(false)).toContain('value="Отель"')
  expect(resolveAvailableFunds).toHaveBeenCalledWith('2027-01', plan.id)
})

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { plannedEventQueryKeys } from '@/entities/planned-event/api/plannedEventQueryKeys'
import type { PlannedEvent } from '@/entities/planned-event/model/types'

import { emptyPlannedExpenseFormValues } from '../lib/plannedExpenseFormValues'
import { CreatePlannedExpenseFields } from './CreatePlannedExpenseFields'

it('показывает проверку средств только для трат, которые войдут в прогноз', () => {
  const queryClient = new QueryClient()
  const trip: PlannedEvent = {
    id: 'trip',
    title: 'Поездка',
    icon_name: 'plane',
    icon_color: 'blue',
    include_in_forecast: false,
  }
  queryClient.setQueryData(plannedEventQueryKeys.all, [
    trip,
    { ...trip, id: 'holiday', title: 'Праздник', include_in_forecast: true },
  ])
  const resolveAvailableFunds = vi.fn(() => ({ pool: 10_000, savings: 0 }))
  const values = {
    ...emptyPlannedExpenseFormValues(),
    title: 'Гостиница',
    planned_date: '2027-01-10',
    amount: '15000',
  }
  const renderForm = (eventId: string) =>
    renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(CreatePlannedExpenseFields, {
          values: { ...values, event_id: eventId },
          categories: [],
          onChange: vi.fn(),
          patchValues: vi.fn(),
          onSubmit: vi.fn(),
          isPending: false,
          resolveAvailableFunds,
        }),
      ),
    )

  const excluded = renderForm(trip.id)
  expect(excluded).toContain('Трата войдёт в прогноз, когда вы включите событие.')
  expect(resolveAvailableFunds).not.toHaveBeenCalled()

  for (const eventId of ['holiday', '']) {
    const included = renderForm(eventId)
    expect(included).not.toContain('Трата войдёт в прогноз')
    expect(included).toContain('Доступные средства')
    expect(included).toContain('value="Гостиница"')
  }
  expect(resolveAvailableFunds).toHaveBeenCalledTimes(2)
})

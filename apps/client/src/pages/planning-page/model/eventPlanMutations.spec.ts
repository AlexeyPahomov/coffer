import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'

import * as planApi from '@/entities/planned-expense/api/plannedExpenseApi'
import { plannedExpenseQueryKeys } from '@/entities/planned-expense/api/plannedExpenseQueryKeys'
import { useFinishPlannedExpenseMutation } from '@/entities/planned-expense/api/useFinishPlannedExpenseMutation'
import { usePlannedExpenseStatusMutation } from '@/entities/planned-expense/api/usePlannedExpenseStatusMutation'
import { useUpdatePlannedExpenseMutation } from '@/entities/planned-expense/api/useUpdatePlannedExpenseMutation'
import { fullReserveMutationArgs } from '@/entities/planned-expense/lib/fullReserveMutationArgs'
import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { useCreatePlannedExpenseForm } from '@/features/create-planned-expense/model/useCreatePlannedExpenseForm'

import { plan } from '../eventPlan.fixture'

afterEach(() => vi.restoreAllMocks())

function renderWithClient<T>(client: QueryClient, useValue: () => T): T {
  let result: T
  function Probe() {
    result = useValue()
    return null
  }
  renderToStaticMarkup(
    createElement(QueryClientProvider, { client }, createElement(Probe)),
  )
  return result!
}

it('отправляет очищенное описание плана в PATCH', async () => {
  const update = vi
    .spyOn(planApi, 'updatePlannedExpense')
    .mockResolvedValue(plan)
  const form = renderWithClient(new QueryClient(), () =>
    useCreatePlannedExpenseForm({
      editingPlannedExpense: { ...plan, description: '   ' },
    }),
  )
  await form.submit()
  expect(update).toHaveBeenCalledWith(
    plan.id,
    expect.objectContaining({ description: '' }),
  )
})

it('после правки сразу обновляет сумму и поручает серверу расчёт полного резерва', async () => {
  const client = new QueryClient()
  const all = plannedExpenseQueryKeys.all
  const month = plannedExpenseQueryKeys.byPeriod(plan.period_month)
  client.setQueryData(all, [plan])
  client.setQueryData(month, [plan])
  const updated = { ...plan, amount: 10000 }
  const reserved: PlannedExpense = {
    ...updated,
    status: 'RESERVED',
    reserved_amount: updated.amount,
  }
  const patch = vi
    .spyOn(planApi, 'updatePlannedExpense')
    .mockResolvedValueOnce(updated)
    .mockResolvedValueOnce(reserved)
  const edit = renderWithClient(client, useUpdatePlannedExpenseMutation)
  const status = renderWithClient(client, usePlannedExpenseStatusMutation)
  await edit.mutateAsync({ id: plan.id, payload: { amount: updated.amount } })
  expect(client.getQueryData(all)).toEqual([updated])
  expect(client.getQueryData(month)).toEqual([updated])
  await status.mutateAsync(fullReserveMutationArgs(plan.id))
  expect(patch).toHaveBeenLastCalledWith(plan.id, { status: 'RESERVED' })
  expect(client.getQueryData(all)).toEqual([reserved])
  expect(client.getQueryData(month)).toEqual([reserved])
})

it('при переносе плана удаляет его из старого месяца и добавляет в новый', async () => {
  const client = new QueryClient()
  const moved = {
    ...plan,
    period_month: '2027-02',
    planned_date: '2027-02-01',
    planned_date_end: null,
  }
  const oldMonth = plannedExpenseQueryKeys.byPeriod(plan.period_month)
  const newMonth = plannedExpenseQueryKeys.byPeriod(moved.period_month)
  client.setQueryData(oldMonth, [plan])
  client.setQueryData(newMonth, [])
  vi.spyOn(planApi, 'updatePlannedExpense').mockResolvedValue(moved)
  const edit = renderWithClient(client, useUpdatePlannedExpenseMutation)
  await edit.mutateAsync({
    id: plan.id,
    payload: { planned_date: moved.planned_date, planned_date_end: null },
  })
  expect(client.getQueryData(oldMonth)).toEqual([])
  expect(client.getQueryData(newMonth)).toEqual([moved])
})

it('без сети освобождает форму и не проводит расход автоматически при подключении', async () => {
  const client = new QueryClient()
  const finish = vi.spyOn(planApi, 'finishPlannedExpense').mockResolvedValue({
    ...plan,
    status: 'COMPLETED',
    completed_expense_id: 'paid',
  })
  const mutation = renderWithClient(client, useFinishPlannedExpenseMutation)
  const args = { id: plan.id, amount: plan.amount, date: plan.planned_date }
  client.mount()
  try {
    onlineManager.setOnline(false)
    await expect(mutation.mutateAsync(args)).rejects.toThrow('Нет сети')
    expect(client.isMutating()).toBe(0)
    onlineManager.setOnline(true)
    await client.resumePausedMutations()
    expect(finish).not.toHaveBeenCalled()
    await mutation.mutateAsync(args)
    expect(finish).toHaveBeenCalledTimes(1)
  } finally {
    onlineManager.setOnline(true)
    client.unmount()
  }
})

it.each([
  { disconnect: false, scenario: 'дожидается обновления списков' },
  {
    disconnect: true,
    scenario: 'освобождает форму при обрыве связи во время обновления списков',
  },
])(
  'после проведения сразу заменяет резерв в кеше и $scenario',
  async ({ disconnect }) => {
    const client = new QueryClient()
    const reserved: PlannedExpense = {
      ...plan,
      status: 'RESERVED',
      reserved_amount: plan.amount,
    }
    const completed: PlannedExpense = {
      ...plan,
      status: 'COMPLETED',
      completed_expense_id: 'paid',
    }
    const all = plannedExpenseQueryKeys.all
    const month = plannedExpenseQueryKeys.byPeriod(plan.period_month)
    client.setQueryData(all, [reserved])
    client.setQueryData(month, [reserved])
    vi.spyOn(planApi, 'finishPlannedExpense').mockResolvedValue(completed)
    let resolve!: (plans: PlannedExpense[]) => void
    const refetch = new Promise<PlannedExpense[]>((done) => {
      resolve = done
    })
    const observer = new QueryObserver(client, {
      queryKey: all,
      queryFn: () => refetch,
      staleTime: Infinity,
    })
    const unsubscribe = observer.subscribe(() => {})
    const mutation = renderWithClient(client, useFinishPlannedExpenseMutation)
    const pending = mutation.mutateAsync({
      id: plan.id,
      amount: plan.amount,
      date: plan.planned_date,
    })
    try {
      await vi.waitFor(() =>
        expect(client.isFetching({ queryKey: all })).toBe(1),
      )
      expect(client.getQueryData(all)).toEqual([completed])
      expect(client.getQueryData(month)).toEqual([completed])
      expect(client.isMutating()).toBe(1)
      if (disconnect) {
        onlineManager.setOnline(false)
        await vi.waitFor(() => expect(client.isMutating()).toBe(0))
        expect(client.isFetching({ queryKey: all })).toBe(1)
        expect(client.getQueryData(all)).toEqual([completed])
      }
    } finally {
      onlineManager.setOnline(true)
      resolve([completed])
      await pending
      unsubscribe()
    }
    expect(client.isMutating()).toBe(0)
  },
)

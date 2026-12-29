import type { QueryClient } from '@tanstack/react-query'

import type { PlannedExpense } from '../model/types'
import { plannedExpenseQueryKeys } from './plannedExpenseQueryKeys'

/** До закрытия формы обновляем и общий список, и кеши затронутых месяцев. */
export async function updatePlannedExpenseCache(
  client: QueryClient,
  updated: PlannedExpense,
) {
  const filter = { queryKey: plannedExpenseQueryKeys.all }
  await client.cancelQueries(filter)
  for (const [key, items] of client.getQueriesData<PlannedExpense[]>(filter)) {
    if (!items) continue
    const period = key[1]
    const remaining = items.filter((item) => item.id !== updated.id)
    if (period && period !== updated.period_month) {
      if (remaining.length !== items.length) client.setQueryData(key, remaining)
      continue
    }
    remaining.push(updated)
    remaining.sort(
      (a, b) =>
        a.planned_date.localeCompare(b.planned_date) ||
        a.created_at.localeCompare(b.created_at),
    )
    client.setQueryData(key, remaining)
  }
}

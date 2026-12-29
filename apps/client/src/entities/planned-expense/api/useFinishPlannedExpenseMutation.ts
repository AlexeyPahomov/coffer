import {
  onlineManager,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import { invalidateDerivedBudgetCaches } from '@/entities/budget'
import { expenseQueryKeys } from '@/entities/expense/api/expenseQueryKeys'

import type {
  FinishPlannedExpensePayload,
  PlannedExpense,
} from '../model/types'
import { finishPlannedExpense } from './plannedExpenseApi'
import { plannedExpenseQueryKeys } from './plannedExpenseQueryKeys'
import { updatePlannedExpenseCache } from './updatePlannedExpenseCache'

export const finishPlannedExpenseKey = ['planned-expense', 'finish'] as const

export type FinishPlannedExpenseMutationArgs = FinishPlannedExpensePayload & {
  id: string
}

export function useFinishPlannedExpenseMutation() {
  const queryClient = useQueryClient()
  const plans = { queryKey: plannedExpenseQueryKeys.all }

  return useMutation<PlannedExpense, Error, FinishPlannedExpenseMutationArgs>({
    mutationKey: finishPlannedExpenseKey,
    // Проведение требует явного действия. Не ставим его в очередь до возврата сети.
    networkMode: 'always',
    retry: false,
    mutationFn: ({ id, ...payload }) => {
      if (!onlineManager.isOnline()) {
        throw new Error(
          'Нет сети. Подключитесь к интернету и повторите проведение.',
        )
      }
      return finishPlannedExpense(id, payload)
    },
    onSuccess: (completed) => updatePlannedExpenseCache(queryClient, completed),
    onSettled: () => {
      // При конфликте расход мог быть проведён в другой вкладке.
      void queryClient.invalidateQueries({ queryKey: expenseQueryKeys.all })
      invalidateDerivedBudgetCaches(queryClient, { includeBootstrap: true })
      const refresh = queryClient.invalidateQueries(plans)
      // Применённый ответ уже в кеше. При обрыве связи фоновая загрузка
      // продолжится после подключения, но форма не должна ждать её повтора.
      if (!onlineManager.isOnline()) return
      let unsubscribe: () => void
      const disconnected = new Promise<void>((resolve) => {
        unsubscribe = onlineManager.subscribe((online) => {
          if (!online) resolve()
        })
      })
      return Promise.race([refresh, disconnected]).finally(() => unsubscribe())
    },
  })
}

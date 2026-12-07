import { useMutation, useQueryClient } from '@tanstack/react-query'

import { invalidatePlannedExpenseCache } from '@/entities/planned-expense/api/invalidatePlannedExpenseCache'
import { plannedExpenseQueryKeys } from '@/entities/planned-expense/api/plannedExpenseQueryKeys'
import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { ApiError } from '@/shared/api/client'

import { deletePlannedEvent } from './plannedEventApi'
import { plannedEventQueryKeys } from './plannedEventQueryKeys'

export function useDeletePlannedEventMutation() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, { id: string; deletePlans: boolean }>({
    mutationFn: ({ id, deletePlans }) => deletePlannedEvent(id, deletePlans),
    onSuccess: async (_, { id, deletePlans }) => {
      const plansQuery = { queryKey: plannedExpenseQueryKeys.all }

      if (deletePlans) {
        await queryClient.cancelQueries(plansQuery)
        queryClient.setQueriesData<PlannedExpense[]>(plansQuery, (plans) =>
          plans?.filter((plan) => plan.event_id !== id),
        )
        invalidatePlannedExpenseCache(queryClient)
      } else {
        void queryClient.invalidateQueries(plansQuery)
      }

      return queryClient.invalidateQueries({
        queryKey: plannedEventQueryKeys.all,
      })
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({
          queryKey: plannedEventQueryKeys.all,
        })
      }
    },
  })
}

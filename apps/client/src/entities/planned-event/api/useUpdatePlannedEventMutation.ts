import { useMutation, useQueryClient } from '@tanstack/react-query'

import type { PlannedEvent, UpdatePlannedEventPayload } from '../model/types'
import { updatePlannedEvent } from './plannedEventApi'
import { plannedEventQueryKeys } from './plannedEventQueryKeys'

type UpdateArgs = {
  id: string
  payload: UpdatePlannedEventPayload
}

export function useUpdatePlannedEventMutation() {
  const queryClient = useQueryClient()

  return useMutation<PlannedEvent, Error, UpdateArgs>({
    mutationFn: ({ id, payload }) => updatePlannedEvent(id, payload),
    onSuccess: async (updatedEvent) => {
      const queryKey = plannedEventQueryKeys.all
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<PlannedEvent[]>(queryKey, (events) =>
        events?.map((event) =>
          event.id === updatedEvent.id ? updatedEvent : event,
        ),
      )
      return queryClient.invalidateQueries({ queryKey })
    },
  })
}

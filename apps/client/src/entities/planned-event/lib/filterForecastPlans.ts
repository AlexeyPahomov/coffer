import type { PlannedEvent } from '../model/types'

export function filterForecastPlans<T extends { event_id: string | null }>(
  plans: readonly T[],
  events: readonly PlannedEvent[],
): readonly T[] {
  const excludedEventIds = new Set(
    events
      .filter((event) => event.include_in_forecast === false)
      .map((event) => event.id),
  )

  if (excludedEventIds.size === 0) return plans

  return plans.filter(
    (plan) => !plan.event_id || !excludedEventIds.has(plan.event_id),
  )
}

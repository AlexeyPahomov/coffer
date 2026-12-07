import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { isActivePlannedExpenseCommitment } from '@/processes/forecasting'

type LinkablePlan = Pick<
  PlannedExpense,
  'id' | 'event_id' | 'status' | 'period_month'
>

export function hasLinkedForecastPlans(
  plans: readonly LinkablePlan[],
  firstMonth: string,
  lastMonth: string,
  excludePlanId?: string | null,
): boolean {
  return plans.some(
    (plan) =>
      plan.event_id &&
      plan.id !== excludePlanId &&
      plan.period_month >= firstMonth &&
      plan.period_month <= lastMonth &&
      isActivePlannedExpenseCommitment(plan.status),
  )
}

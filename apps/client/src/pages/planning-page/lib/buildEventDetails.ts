import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { planFundingSources } from '@/widgets/planning-summary'

type EventMonth = {
  period: string
  plans: PlannedExpense[]
  total: number
}

/** Стоимость всех планов события, включая проведённые по плановой сумме. */
export function buildEventDetails(
  eventId: string,
  allPlans: readonly PlannedExpense[],
  savingsCategoryIds: ReadonlySet<string>,
) {
  const linked = allPlans
    .filter((plan) => plan.event_id === eventId)
    .sort((a, b) => a.planned_date.localeCompare(b.planned_date))
  const plans = linked.filter((plan) => plan.status !== 'CANCELLED')
  const months = new Map<string, EventMonth>()
  let total = 0
  let savings = 0
  let to = ''

  for (const plan of plans) {
    const period = plan.period_month
    let month = months.get(period)
    if (!month) {
      month = { period, plans: [], total: 0 }
      months.set(period, month)
    }
    month.plans.push(plan)
    month.total += plan.amount
    total += plan.amount
    savings += planFundingSources(plan, savingsCategoryIds).savings
    const end = plan.planned_date_end ?? plan.planned_date
    if (end > to) to = end
  }

  return {
    months: [...months.values()],
    cancelled: linked.filter((plan) => plan.status === 'CANCELLED'),
    count: plans.length,
    from: plans[0]?.planned_date,
    to,
    total,
    savings,
  }
}

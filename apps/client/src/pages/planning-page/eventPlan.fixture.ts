import type { PlannedExpense } from '@/entities/planned-expense/model/types'

export const plan: PlannedExpense = {
  id: 'hotel',
  user_id: 'user',
  title: 'Отель',
  description: null,
  icon_name: 'gift',
  icon_color: 'blue',
  event_id: 'trip',
  amount: 5000,
  reserved_amount: 0,
  planned_date: '2027-01-03',
  planned_date_end: '2027-01-17',
  status: 'PLANNED',
  category_id: null,
  savings_category_id: 'savings',
  savings_amount: 3000,
  budget_month_id: 'jan',
  period_month: '2027-01',
  created_at: '',
  updated_at: '',
}

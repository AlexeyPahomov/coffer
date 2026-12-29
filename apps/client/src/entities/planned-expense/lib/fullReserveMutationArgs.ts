import type { PlannedExpenseStatus } from '../model/types'

export type PlannedExpenseStatusMutationArgs = {
  id: string
  status: PlannedExpenseStatus
  reserveAmount?: number
}

/** Без явной суммы сервер резервирует всю актуальную стоимость плана. */
export function fullReserveMutationArgs(
  id: string,
): PlannedExpenseStatusMutationArgs {
  return { id, status: 'RESERVED' }
}

/** Снять резерв: PLANNED + reserved_amount = 0. */
export function unreservePlannedExpenseMutationArgs(
  id: string,
): PlannedExpenseStatusMutationArgs {
  return { id, status: 'PLANNED', reserveAmount: 0 }
}

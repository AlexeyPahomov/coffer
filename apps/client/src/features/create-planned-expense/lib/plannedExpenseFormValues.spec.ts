import { describe, expect, it } from 'vitest'

import {
  resolvePlannedExpenseFormValues,
  resolvePlannedExpenseSavingsAmountError,
} from './plannedExpenseFormValues'

describe('resolvePlannedExpenseSavingsAmountError', () => {
  const base = { amount: '100000', savings_category_id: 'cat-savings' }

  it('без конверта накоплений ошибки нет', () => {
    expect(
      resolvePlannedExpenseSavingsAmountError({
        ...base,
        savings_category_id: '',
        savings_amount: '',
      }),
    ).toBeNull()
  })

  it('конверт выбран, сумма не указана — без текста ошибки', () => {
    expect(
      resolvePlannedExpenseSavingsAmountError({ ...base, savings_amount: '' }),
    ).toBeNull()
  })

  it('доля больше суммы плана', () => {
    expect(
      resolvePlannedExpenseSavingsAmountError({
        ...base,
        savings_amount: '150000',
      }),
    ).toMatch(/больше суммы плана/)
  })

  it('корректная доля', () => {
    expect(
      resolvePlannedExpenseSavingsAmountError({
        ...base,
        savings_amount: '30000',
      }),
    ).toBeNull()
  })
})

it('предвыбирает событие только для создания плана в редакторе события', () => {
  expect(resolvePlannedExpenseFormValues(null, 'trip').event_id).toBe('trip')
  expect(resolvePlannedExpenseFormValues(null).event_id).toBe('')
})

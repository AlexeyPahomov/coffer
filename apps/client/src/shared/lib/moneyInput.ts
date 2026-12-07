import { formatMoneyAmount } from '@coffer/shared'
import type { ChangeEvent } from 'react'

const groupingSeparator = '\u00a0'

function groupMoneyInput(value: string): string {
  const ungrouped = value.replace(/\s/g, '')
  if (!/^[+-]?\d*(?:[.,]\d*)?$/.test(ungrouped)) {
    return value
  }

  return ungrouped.replace(/^[+-]?\d+/, (integer) =>
    integer.replace(/\B(?=(\d{3})+$)/g, groupingSeparator),
  )
}

export function formatMoneyInputOnBlur(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) {
    return ''
  }

  return formatMoneyAmount(trimmed) || trimmed
}

export function moneyAmountToFormValue(amount: number | string): string {
  return formatMoneyAmount(amount)
}

export function bindMoneyAmountField(
  value: string,
  onValueChange: (value: string) => void,
) {
  const displayedValue = groupMoneyInput(value)

  return {
    value: displayedValue,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget
      const raw = input.value
      const formatted = groupMoneyInput(raw)

      if (formatted !== raw) {
        const caret = input.selectionStart ?? raw.length
        let remaining = raw.slice(0, caret).replace(/\s/g, '').length
        let nextCaret = 0
        while (remaining > 0) {
          if (formatted[nextCaret] !== groupingSeparator) remaining--
          nextCaret++
        }

        // Move past a restored separator so the next Delete can reach the digit.
        if (
          formatted === displayedValue &&
          formatted[nextCaret] === groupingSeparator &&
          (event.nativeEvent as InputEvent).inputType === 'deleteContentForward'
        ) {
          nextCaret++
        }

        input.value = formatted
        input.setSelectionRange(nextCaret, nextCaret)
      }

      onValueChange(formatted)
    },
    onBlur: () => {
      onValueChange(formatMoneyInputOnBlur(value))
    },
  }
}

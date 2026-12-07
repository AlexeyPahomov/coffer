import { parseMoneyInput } from '@coffer/shared'
import type { ChangeEvent } from 'react'
import { expect, it, vi } from 'vitest'

import { bindMoneyAmountField } from './moneyInput'

function changeAmount(
  previous: string,
  value: string,
  caret: number,
  inputType: string,
) {
  const onValueChange = vi.fn()
  const input = { value, selectionStart: caret, setSelectionRange: vi.fn() }

  bindMoneyAmountField(previous, onValueChange).onChange({
    currentTarget: input,
    nativeEvent: { inputType },
  } as unknown as ChangeEvent<HTMLInputElement>)

  expect(onValueChange).toHaveBeenCalledWith(input.value)
  return input
}

it.each([
  ['1000', '1\u00a0000'],
  ['1234567,', '1\u00a0234\u00a0567,'],
  ['1234.50', '1\u00a0234.50'],
  ['-1234,05', '-1\u00a0234,05'],
  ['', ''],
])('groups the integer part of %j for display', (raw, expected) => {
  expect(bindMoneyAmountField(raw, vi.fn()).value).toBe(expected)
})

it('adds the first separator as the amount reaches four digits', () => {
  const input = changeAmount('123', '1234', 4, 'insertText')

  expect(input.value).toBe('1\u00a0234')
  expect(input.setSelectionRange).toHaveBeenCalledWith(5, 5)
})

it('keeps the caret before the remaining digits when grouping changes', () => {
  const input = changeAmount('1\u00a0234', '1\u00a02934', 4, 'insertText')

  expect(input.value).toBe('12\u00a0934')
  expect(input.setSelectionRange).toHaveBeenCalledWith(4, 4)
})

it.each([
  ['deleteContentBackward', 2],
  ['deleteContentForward', 3],
])('moves the caret past the separator in the direction of %s', (inputType, caret) => {
  const input = changeAmount('12\u00a0345', '12345', 2, inputType)

  expect(input.value).toBe('12\u00a0345')
  expect(input.setSelectionRange).toHaveBeenCalledWith(caret, caret)
})

it('groups pasted amounts containing spaces and keeps the fractional part', () => {
  const pasted = '1 234\u202f567,80'
  const input = changeAmount('', pasted, pasted.length, 'insertFromPaste')

  expect(input.value).toBe('1\u00a0234\u00a0567,80')
  expect(input.setSelectionRange).toHaveBeenCalledWith(pasted.length, pasted.length)
  expect(parseMoneyInput(input.value)).toBe(1234567.8)
})

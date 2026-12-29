import {
  Check,
  Lock,
  LockOpen,
  MoreVertical,
  Pencil,
  RotateCcw,
  Trash2,
  Unlink,
} from 'lucide-react'
import { useState } from 'react'

import { useDeletePlannedExpenseMutation } from '@/entities/planned-expense/api/useDeletePlannedExpenseMutation'
import { usePlannedExpenseStatusMutation } from '@/entities/planned-expense/api/usePlannedExpenseStatusMutation'
import { useUnfinishPlannedExpenseMutation } from '@/entities/planned-expense/api/useUnfinishPlannedExpenseMutation'
import { useUpdatePlannedExpenseMutation } from '@/entities/planned-expense/api/useUpdatePlannedExpenseMutation'
import { canFinishPlannedExpense } from '@/entities/planned-expense/lib/canFinishPlannedExpense'
import { canUnfinishPlannedExpense } from '@/entities/planned-expense/lib/canUnfinishPlannedExpense'
import {
  fullReserveMutationArgs,
  unreservePlannedExpenseMutationArgs,
} from '@/entities/planned-expense/lib/fullReserveMutationArgs'
import { PLANNED_EXPENSE_STATUS_LABELS } from '@/entities/planned-expense/lib/plannedExpenseStatus'
import { resolvePlannedExpenseCategory } from '@/entities/planned-expense/lib/resolvePlannedExpenseCategory'
import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { PlannedExpenseIconAvatar } from '@/entities/planned-expense/ui/PlannedExpenseIconAvatar'
import { PlannedExpenseSourceIcon } from '@/entities/planned-expense/ui/PlannedExpenseSourceIcon'
import {
  formatDateRangeLabel,
  formatDateRangeLabelWithoutYear,
} from '@/shared/lib/date'
import { getErrorMessage } from '@/shared/lib/errors'
import { formatMoneyWithRub } from '@/shared/lib/format'
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui'

import type { usePlanningPage } from '../model/usePlanningPage'
import type { EventPlanAction } from './EventPlanForm'

type EventPlanRowProps = {
  plan: PlannedExpense
  page: Pick<
    ReturnType<typeof usePlanningPage>,
    'expenseCategories' | 'savingsCategories'
  >
  onAction: (action: EventPlanAction) => void
  initiallySelected?: boolean
}

export function EventPlanRow({
  plan,
  page,
  onAction,
  initiallySelected,
}: EventPlanRowProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const status = usePlannedExpenseStatusMutation()
  const remove = useDeletePlannedExpenseMutation()
  const unfinish = useUnfinishPlannedExpenseMutation()
  const detach = useUpdatePlannedExpenseMutation()
  const pending =
    status.isPending ||
    remove.isPending ||
    unfinish.isPending ||
    detach.isPending
  const error = status.error ?? remove.error ?? unfinish.error ?? detach.error
  const editable = plan.status === 'PLANNED'
  const reserved = plan.status === 'RESERVED'
  const canUnfinish = canUnfinishPlannedExpense(plan)
  const category =
    resolvePlannedExpenseCategory(plan, page.expenseCategories) ??
    resolvePlannedExpenseCategory(plan, page.savingsCategories)
  const savingsCategory = page.savingsCategories.find(
    (item) => item.id === plan.savings_category_id,
  )
  const formatDate =
    plan.status === 'CANCELLED'
      ? formatDateRangeLabel
      : formatDateRangeLabelWithoutYear
  const edit = () => onAction({ kind: 'edit', plan })

  return (
    <li>
      <div className="relative -mx-2 grid grid-cols-[auto_minmax(0,1fr)_auto_auto_1.75rem] items-center gap-x-2 rounded-lg px-2 py-3 hover:bg-muted has-[:focus-visible]:bg-muted">
        {editable && (
          <button
            type="button"
            aria-label={`Изменить план «${plan.title}»`}
            className="absolute inset-0 size-full cursor-pointer rounded-lg focus-visible:ring-2 focus-visible:ring-ring"
            disabled={pending || confirmDelete}
            onClick={edit}
          />
        )}
        <PlannedExpenseIconAvatar
          iconName={plan.icon_name}
          iconColor={plan.icon_color}
          className="size-9"
        />
        <div className="min-w-0">
          <div className="font-medium wrap-anywhere">{plan.title}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {formatDate(plan.planned_date, plan.planned_date_end)}
            {!editable && (
              <span className={reserved ? 'text-orange' : 'font-medium'}>
                {' · '}
                {PLANNED_EXPENSE_STATUS_LABELS[plan.status]}
              </span>
            )}
          </div>
        </div>
        <div className="relative flex items-center justify-center px-1">
          <PlannedExpenseSourceIcon
            category={category}
            savingsCategory={savingsCategory}
            amount={plan.amount}
            savingsAmount={plan.savings_amount}
          />
        </div>
        <span className="font-medium whitespace-nowrap tabular-nums">
          {formatMoneyWithRub(plan.amount)}
        </span>
        {(editable || reserved || canUnfinish) && (
          <DropdownMenu
            onOpenChange={(open) => {
              if (open && error) {
                status.reset()
                remove.reset()
                detach.reset()
                unfinish.reset()
              }
            }}
          >
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="relative text-muted-foreground hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent"
                data-selected-plan={initiallySelected || undefined}
                aria-label={`Действия с планом «${plan.title}»`}
                isLoading={pending}
                disabled={confirmDelete}
              >
                <MoreVertical />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {editable && (
                <>
                  <DropdownMenuItem onSelect={edit}>
                    <Pencil /> Изменить
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      status.mutate(fullReserveMutationArgs(plan.id))
                    }
                  >
                    <Lock /> Зарезервировать
                  </DropdownMenuItem>
                </>
              )}
              {reserved && (
                <DropdownMenuItem
                  onSelect={() =>
                    status.mutate(unreservePlannedExpenseMutationArgs(plan.id))
                  }
                >
                  <LockOpen /> Снять резерв
                </DropdownMenuItem>
              )}
              {reserved && canFinishPlannedExpense(plan) && (
                <DropdownMenuItem
                  onSelect={() => onAction({ kind: 'finish', plan })}
                >
                  <Check /> Провести расход
                </DropdownMenuItem>
              )}
              {canUnfinish && (
                <DropdownMenuItem onSelect={() => unfinish.mutate(plan.id)}>
                  <RotateCcw /> Отменить проведение
                </DropdownMenuItem>
              )}
              {editable && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() =>
                      detach.mutate({
                        id: plan.id,
                        payload: { event_id: null },
                      })
                    }
                  >
                    <Unlink /> Убрать из события
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setConfirmDelete(true)}
                  >
                    <Trash2 /> Удалить план
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {confirmDelete && editable && (
        <div className="mb-3 flex flex-wrap items-center justify-end gap-2 text-xs">
          <span className="mr-auto">Удалить план из бюджета?</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => setConfirmDelete(false)}
          >
            Отмена
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            isLoading={remove.isPending}
            onClick={() => remove.mutate(plan.id)}
          >
            Удалить
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {getErrorMessage(error, 'Не удалось изменить план')}
        </p>
      )}
    </li>
  )
}

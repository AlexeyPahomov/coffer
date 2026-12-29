import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { useCreatePlannedExpenseForm } from '@/features/create-planned-expense/model/useCreatePlannedExpenseForm'
import { CreatePlannedExpenseFields } from '@/features/create-planned-expense/ui/CreatePlannedExpenseFields'
import {
  finishPlannedExpenseDialogDescription,
  formatFinishPlannedExpenseSavingsNote,
} from '@/features/finish-planned-expense/lib/finishPlannedExpenseDialogCopy'
import { useFinishPlannedExpenseForm } from '@/features/finish-planned-expense/model/useFinishPlannedExpenseForm'
import { FinishPlannedExpenseFields } from '@/features/finish-planned-expense/ui/FinishPlannedExpenseFields'
import { getErrorMessage } from '@/shared/lib/errors'
import { Button } from '@/shared/ui'

import type { usePlanningPage } from '../model/usePlanningPage'

export type EventPlanAction =
  | { kind: 'create' }
  | { kind: 'edit' | 'finish'; plan: PlannedExpense }

type EventPlanFormProps = {
  page: Pick<
    ReturnType<typeof usePlanningPage>,
    'expenseCategories' | 'savingsCategories' | 'resolveAvailableFunds'
  >
  eventId: string
  isFinishing?: boolean
  action: EventPlanAction
  onBack: () => void
}

function PlanFields({ page, eventId, action, onBack }: EventPlanFormProps) {
  const item = action.kind === 'edit' ? action.plan : null
  const form = useCreatePlannedExpenseForm({
    editingPlannedExpense: item,
    initialEventId: eventId,
    onSuccess: onBack,
  })

  return (
    <>
      <CreatePlannedExpenseFields
        values={form.values}
        categories={page.expenseCategories}
        savingsCategories={page.savingsCategories}
        resolveAvailableFunds={page.resolveAvailableFunds}
        editingPlanId={item?.id}
        onChange={form.handleChange}
        patchValues={form.patchValues}
        onSubmit={() =>
          void form.submit().catch(() => {
            // Сообщение об ошибке берём из мутации ниже.
          })
        }
        isPending={form.isPending}
        isSubmitDisabled={form.isSubmitDisabled}
        submitLabel={item ? 'Сохранить' : 'Добавить план'}
      />
      {form.error && (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(form.error, 'Не удалось сохранить план')}
        </p>
      )}
    </>
  )
}

function FinishFields({
  page,
  plan,
  onBack,
}: Pick<EventPlanFormProps, 'page' | 'onBack'> & { plan: PlannedExpense }) {
  const form = useFinishPlannedExpenseForm({ item: plan, onSuccess: onBack })
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {finishPlannedExpenseDialogDescription}{' '}
        {formatFinishPlannedExpenseSavingsNote(plan)}
      </p>
      <FinishPlannedExpenseFields
        item={plan}
        categories={page.expenseCategories}
        form={form}
      />
    </>
  )
}

export function EventPlanForm(props: EventPlanFormProps) {
  const { action, onBack, page } = props
  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 sm:p-6">
      {action.kind === 'finish' ? (
        <FinishFields page={page} plan={action.plan} onBack={onBack} />
      ) : (
        <PlanFields {...props} />
      )}
      <Button
        type="button"
        className="w-full"
        variant="outline"
        disabled={props.isFinishing}
        onClick={onBack}
      >
        Отмена
      </Button>
    </div>
  )
}

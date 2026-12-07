import { useDeletePlannedEventMutation } from '@/entities/planned-event/api/useDeletePlannedEventMutation'
import type { PlannedEvent } from '@/entities/planned-event/model/types'
import { getErrorMessage } from '@/shared/lib/errors'
import { Button, ResponsiveFormDialog } from '@/shared/ui'

export type DeletePlannedEventDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  event: PlannedEvent | null
}

export function DeletePlannedEventDialog({
  open,
  onOpenChange,
  event,
}: DeletePlannedEventDialogProps) {
  const mutation = useDeletePlannedEventMutation()
  const deletePlans = event?.include_in_forecast === false
  const description = !event
    ? ''
    : deletePlans
      ? `Событие «${event.title}» и все его планы будут удалены. Проведённые расходы и переводы сохранятся.`
      : `«${event.title}» будет удалено. Планы останутся, но без события.`

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      mutation.reset()
    }
    onOpenChange(nextOpen)
  }

  const confirm = () => {
    if (!event) {
      return
    }
    mutation.mutate(
      { id: event.id, deletePlans },
      { onSuccess: () => handleOpenChange(false) },
    )
  }

  return (
    <ResponsiveFormDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Удалить событие?"
      description={description}
      bodyClassName="space-y-3"
    >
      {description ? (
        <p aria-hidden="true" className="text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
      {mutation.isError ? (
        <p className="text-sm text-destructive">
          {getErrorMessage(mutation.error, 'Не удалось удалить событие')}
        </p>
      ) : null}
      <div className="mx-auto grid w-max max-w-full grid-cols-1 gap-2 md:grid-cols-2">
        <Button
          type="button"
          size="lg"
          variant="destructive"
          isLoading={mutation.isPending}
          disabled={mutation.isPending}
          onClick={confirm}
        >
          Удалить
        </Button>
        <Button
          type="button"
          size="lg"
          variant="outline"
          disabled={mutation.isPending}
          onClick={() => handleOpenChange(false)}
        >
          Отмена
        </Button>
      </div>
    </ResponsiveFormDialog>
  )
}

import { useIsMutating } from '@tanstack/react-query'
import { ArrowLeft, Plus } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { formatPeriodMonthLabel } from '@/entities/budget'
import type { PlannedEvent } from '@/entities/planned-event/model/types'
import { finishPlannedExpenseKey } from '@/entities/planned-expense/api/useFinishPlannedExpenseMutation'
import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { formatDateRangeLabel } from '@/shared/lib/date'
import { getErrorMessage } from '@/shared/lib/errors'
import { formatMoneyWithRub } from '@/shared/lib/format'
import { pluralRu } from '@/shared/lib/plural'
import { Button } from '@/shared/ui'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/shared/ui/sheet'

import { buildEventDetails } from '../lib/buildEventDetails'
import type { usePlanningPage } from '../model/usePlanningPage'
import { EventHeader } from './EventHeader'
import { EventPlanForm, type EventPlanAction } from './EventPlanForm'
import { EventPlanRow } from './EventPlanRow'

const actionTitles = {
  create: 'Добавить план',
  edit: 'Изменить план',
  finish: 'Провести расход',
}

type PlanningEventSheetProps = {
  page: ReturnType<typeof usePlanningPage>
  event: PlannedEvent
  saveError: React.ReactNode
  initialPlan?: PlannedExpense
  onClose: () => void
  onDeleteEvent: (event: PlannedEvent) => void
}

export function PlanningEventSheet({
  page,
  event,
  saveError,
  initialPlan,
  onClose,
  onDeleteEvent,
}: PlanningEventSheetProps) {
  const titleInput = useRef<HTMLInputElement>(null)
  const closing = useRef(false)
  const opener = useRef<HTMLElement | null>(null)
  const [action, setAction] = useState<EventPlanAction | null>(
    initialPlan?.status === 'PLANNED'
      ? { kind: 'edit', plan: initialPlan }
      : null,
  )
  const finishingCount = useIsMutating({ mutationKey: finishPlannedExpenseKey })
  const isFinishing = action?.kind === 'finish' && finishingCount > 0
  const details = useMemo(
    () => buildEventDetails(event.id, page.allPlanned, page.savingsCategoryIds),
    [event.id, page.allPlanned, page.savingsCategoryIds],
  )
  const back = () =>
    setAction((current) => (current === action ? null : current))
  const add = () => setAction({ kind: 'create' })

  return (
    <Sheet
      defaultOpen
      onOpenChange={(open) => {
        closing.current = !open
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={false}
        onPointerDownOutside={(e) => {
          if (isFinishing) e.preventDefault()
          else titleInput.current?.blur()
        }}
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-none data-[side=right]:md:max-w-[500px]"
        onCloseAutoFocus={(e) => {
          if (!closing.current) return
          e.preventDefault()
          opener.current?.focus({ preventScroll: true })
          onClose()
        }}
        onOpenAutoFocus={(e) => {
          if (document.activeElement instanceof HTMLElement) {
            opener.current = document.activeElement
          }
          if (initialPlan?.status !== 'RESERVED') return
          const trigger = (e.target as HTMLElement).querySelector<HTMLElement>(
            '[data-selected-plan]',
          )
          if (trigger) {
            e.preventDefault()
            trigger.focus()
            trigger.scrollIntoView({ block: 'center' })
          }
        }}
        onEscapeKeyDown={(e) => {
          if (titleInput.current && e.target === titleInput.current) {
            e.preventDefault()
            titleInput.current.value = event.title
            titleInput.current.blur()
          } else if (action) {
            e.preventDefault()
            if (!isFinishing) back()
          }
        }}
      >
        {action ? (
          <header className="flex shrink-0 items-center gap-3 border-b px-4 py-3 sm:px-6">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={isFinishing}
              aria-label="Назад к планам"
              onClick={back}
            >
              <ArrowLeft />
            </Button>
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate font-semibold">
                {event.title}
              </SheetTitle>
              <SheetDescription className="text-xs">
                {actionTitles[action.kind]}
              </SheetDescription>
            </div>
          </header>
        ) : (
          <EventHeader
            event={event}
            update={page.eventDetailsUpdate}
            titleInput={titleInput}
            description={
              details.from
                ? formatDateRangeLabel(details.from, details.to)
                : 'Нет активных планов'
            }
            onDelete={onDeleteEvent}
          />
        )}

        {saveError}
        {action && (
          <EventPlanForm
            page={page}
            eventId={event.id}
            action={action}
            isFinishing={isFinishing}
            onBack={back}
          />
        )}

        <div
          hidden={!!action}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6"
        >
          {page.plansError && (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(page.plansError, 'Не удалось загрузить планы')}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Сумма планов за всё время
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {formatMoneyWithRub(details.total)}
          </p>
          {details.total > 0 && (
            <div className="mt-4 space-y-2 text-sm tabular-nums">
              <div
                aria-hidden
                className="h-1.5 overflow-hidden rounded-full bg-blue"
              >
                <div
                  className="h-full bg-teal"
                  style={{
                    width: `${(100 * details.savings) / details.total}%`,
                  }}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-blue" />
                Из бюджета
                <span className="ml-auto">
                  {formatMoneyWithRub(details.total - details.savings)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-teal" />
                Из накоплений
                <span className="ml-auto">
                  {formatMoneyWithRub(details.savings)}
                </span>
              </div>
            </div>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={event.include_in_forecast}
            disabled={page.pendingForecastEventId !== undefined}
            onClick={() => page.setEventForecast(event)}
            className="mt-4 flex w-full cursor-pointer items-center justify-between border-y py-3 text-sm disabled:opacity-50"
          >
            Учитывать в прогнозе
            <span
              className={`flex h-6 w-10 rounded-full p-1 ${event.include_in_forecast ? 'justify-end bg-teal' : 'bg-zinc-300'}`}
            >
              <span className="size-4 rounded-full bg-white shadow-sm" />
            </span>
          </button>
          {page.eventsError && (
            <p role="alert" className="text-sm text-destructive">
              {page.eventsError}
            </p>
          )}

          <div className="mt-5 flex items-center justify-between">
            <h3 className="font-semibold">
              {details.count}{' '}
              {pluralRu(details.count, 'план', 'плана', 'планов')}
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="hidden md:inline-flex"
              onClick={add}
            >
              <Plus /> Добавить план
            </Button>
          </div>
          {details.months.map(({ period, plans, total }) => (
            <section key={period} className="mt-5">
              <h4 className="mb-1 flex justify-between border-b pb-2 text-xs font-medium text-muted-foreground">
                {formatPeriodMonthLabel(period)}
                <span className="tabular-nums">
                  {formatMoneyWithRub(total)}
                </span>
              </h4>
              <ul className="divide-y">
                {plans.map((plan) => (
                  <EventPlanRow
                    key={plan.id}
                    plan={plan}
                    page={page}
                    onAction={setAction}
                    initiallySelected={
                      initialPlan?.id === plan.id &&
                      initialPlan.status === 'RESERVED'
                    }
                  />
                ))}
              </ul>
            </section>
          ))}
          {!details.count && !page.plansError && (
            <p className="mt-4 text-sm text-muted-foreground">
              Добавьте план, чтобы рассчитать стоимость события.
            </p>
          )}
          {details.cancelled.length > 0 && (
            <details className="mt-5 text-muted-foreground">
              <summary className="cursor-pointer">
                Отменённые ({details.cancelled.length})
              </summary>
              <ul className="divide-y">
                {details.cancelled.map((plan) => (
                  <EventPlanRow
                    key={plan.id}
                    plan={plan}
                    page={page}
                    onAction={setAction}
                  />
                ))}
              </ul>
            </details>
          )}
        </div>
        {!action && (
          <div className="border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden">
            <Button className="w-full" type="button" onClick={add}>
              <Plus /> Добавить план
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

import { useCallback, useState } from 'react'

import type { PlannedEvent } from '@/entities/planned-event/model/types'
import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { EditPlannedExpenseDialog } from '@/features/create-planned-expense/ui/EditPlannedExpenseDialog'
import { DeletePlannedEventDialog } from '@/features/delete-planned-event/ui/DeletePlannedEventDialog'
import { EditPlannedEventDialog } from '@/features/edit-planned-event/ui/EditPlannedEventDialog'
import { FinishPlannedExpenseDialog } from '@/features/finish-planned-expense/ui/FinishPlannedExpenseDialog'
import { useDesktopPageSectionTitle } from '@/shared/hooks/use-desktop-page-section-title'
import { useIsMobile } from '@/shared/hooks/use-mobile'
import { getErrorMessage } from '@/shared/lib/errors'
import { Button, PageSection } from '@/shared/ui'

import {
  planningPageMonthBodyClassName,
  planningPageMonthTransitionClassName,
  planningPageShellClassName,
  planningPageToolbarStickyClassName,
} from '../lib/planningPageLayout'
import { usePlanningPage } from '../model/usePlanningPage'

import { PlanningEventSheet } from './PlanningEventSheet'
import {
  PlanningPageHeader,
  PlanningPageToolbarSlot,
} from './PlanningPageHeader'
import {
  PlanningPageMonthBody,
  PlanningPageTabsSwitcher,
} from './PlanningPageMonthViews'
import { PlanningPageMonthTransition } from './PlanningPageMonthTransition'

export function PlanningPage() {
  const isMobile = useIsMobile()
  const pageTitle = useDesktopPageSectionTitle('Планирование')
  const page = usePlanningPage()
  const [editingPlanned, setEditingPlanned] = useState<PlannedExpense | null>(
    null,
  )
  const [finishingPlanned, setFinishingPlanned] =
    useState<PlannedExpense | null>(null)
  const [editingEvent, setEditingEvent] = useState<PlannedEvent | null>(null)
  const [deletingEvent, setDeletingEvent] = useState<PlannedEvent | null>(null)

  const [selection, setSelection] = useState<{
    eventId: string
    plan?: PlannedExpense
  } | null>(null)
  const openEvent = useCallback(
    (event: PlannedEvent, plan?: PlannedExpense) => {
      setSelection({ eventId: event.id, plan })
    },
    [],
  )
  const selectedEvent = page.events.find(
    (event) => event.id === selection?.eventId,
  )

  const update = page.eventDetailsUpdate
  const saveError = update.isError ? (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-background px-4 py-2 text-sm text-destructive shadow-md"
    >
      <span className="min-w-0 flex-1 wrap-anywhere">
        {update.variables.payload.title
          ? `Не удалось сохранить название «${update.variables.payload.title}».`
          : 'Не удалось сохранить оформление события.'}{' '}
        {getErrorMessage(update.error, '')}
      </span>
      <Button type="button" size="sm" variant="ghost" onClick={update.reset}>
        Скрыть
      </Button>
    </div>
  ) : null

  return (
    <PageSection
      title={pageTitle}
      header={isMobile ? <PlanningPageHeader page={page} /> : undefined}
      mobileSidebarOnHeader={false}
      className="max-md:gap-2"
    >
      <div className={planningPageShellClassName}>
        {!isMobile ? (
          <div className={planningPageToolbarStickyClassName}>
            <PlanningPageToolbarSlot
              page={page}
              tabs={<PlanningPageTabsSwitcher page={page} />}
            />
          </div>
        ) : null}

        <PlanningPageMonthTransition
          periodMonth={page.periodMonth}
          className={planningPageMonthTransitionClassName}
        >
          <div className={planningPageMonthBodyClassName}>
            <PlanningPageMonthBody
              page={page}
              onEditPlanned={setEditingPlanned}
              onFinishPlanned={setFinishingPlanned}
              onOpenEvent={openEvent}
              onEditEvent={setEditingEvent}
              onDeleteEvent={setDeletingEvent}
            />
          </div>
        </PlanningPageMonthTransition>
      </div>

      {selectedEvent ? (
        <PlanningEventSheet
          page={page}
          event={selectedEvent}
          saveError={saveError}
          initialPlan={selection?.plan}
          onClose={() => setSelection(null)}
          onDeleteEvent={setDeletingEvent}
        />
      ) : saveError ? (
        <div className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-lg">
          {saveError}
        </div>
      ) : null}

      <EditPlannedExpenseDialog
        open={editingPlanned != null}
        onOpenChange={(open) => {
          if (!open) {
            setEditingPlanned(null)
          }
        }}
        item={editingPlanned}
        categories={page.expenseCategories}
        savingsCategories={page.savingsCategories}
        resolveAvailableFunds={page.resolveAvailableFunds}
      />

      <FinishPlannedExpenseDialog
        open={finishingPlanned != null}
        onOpenChange={(open) => {
          if (!open) {
            setFinishingPlanned(null)
          }
        }}
        item={finishingPlanned}
        categories={page.expenseCategories}
      />

      <EditPlannedEventDialog
        open={editingEvent != null}
        onOpenChange={(open) => {
          if (!open) {
            setEditingEvent(null)
          }
        }}
        event={editingEvent}
      />

      <DeletePlannedEventDialog
        open={deletingEvent != null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingEvent(null)
          }
        }}
        event={deletingEvent}
      />
    </PageSection>
  )
}

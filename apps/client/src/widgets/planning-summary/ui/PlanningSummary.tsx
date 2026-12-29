import { memo, useState, type ReactNode } from 'react'

import type { PlannedEvent } from '@/entities/planned-event/model/types'
import type { PlannedExpense } from '@/entities/planned-expense/model/types'
import { cn } from '@/shared/lib/utils'

import type { PlanningSummary as PlanningSummaryData } from '../lib/buildPlanningSummary'
import { PlanningSummaryEvents } from './PlanningSummaryEvents'
import { PlanningSummaryHeadline } from './PlanningSummaryHeadline'
import { PlanningSummarySavings } from './PlanningSummarySavings'
import { PlanningSummaryTimeline } from './PlanningSummaryTimeline'

export type PlanningSummaryProps = {
  summary: PlanningSummaryData
  events: readonly PlannedEvent[]
  /** Переключатель горизонта сводки (свой, не связан с вкладкой «Прогноз»). */
  horizonControl: ReactNode
  contentFallback?: ReactNode
  onOpenEvent: (event: PlannedEvent, plan?: PlannedExpense) => void
  onEditEvent: (event: PlannedEvent) => void
  onDeleteEvent: (event: PlannedEvent) => void
  onToggleForecast: (event: PlannedEvent) => void
  pendingForecastEventId?: string
  eventsError?: string | null
  isEventsLoading?: boolean
  onRetryEvents?: () => void
  className?: string
}

const cardClassName =
  'space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5'

/**
 * memo: смена вкладки перерисовывает всю страницу, а сводка — самая тяжёлая
 * панель; без него свайп к «Сводке» начинается с лишнего рендера.
 */
export const PlanningSummary = memo(function PlanningSummary({
  summary,
  events,
  horizonControl,
  contentFallback,
  onOpenEvent,
  onEditEvent,
  onDeleteEvent,
  onToggleForecast,
  pendingForecastEventId,
  eventsError,
  isEventsLoading,
  onRetryEvents,
  className,
}: PlanningSummaryProps) {
  const [pickedMonth, setPickedMonth] = useState<string | null>(null)
  const hasForecastData = summary.total > 0 || summary.deficitMonths.length > 0
  const showTimeline =
    hasForecastData ||
    summary.months.some((month) => month.excludedPlans.length > 0)
  const selectedMonth = showTimeline
    ? summary.months.find((month) => month.month === pickedMonth) ??
      summary.peakMonth ??
      summary.months.find((month) => month.excludedPlans.length > 0) ??
      summary.months[0]
    : undefined

  return (
    <div className={cn('flex flex-col gap-4 md:gap-6', className)}>
      <section className={cardClassName}>
        <header className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-zinc-800">Сводка планов</h3>
          {horizonControl}
        </header>
        {contentFallback ?? (
          hasForecastData ? (
            <PlanningSummaryHeadline summary={summary} />
          ) : (
            <p className="text-sm text-zinc-500">
              На этом горизонте в прогнозе нет трат.
            </p>
          )
        )}
      </section>

      {!contentFallback && showTimeline ? (
        <section className={cardClassName}>
          <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold text-zinc-800">
              Планы по месяцам
            </h3>
            <span className="text-xs text-zinc-500">
              Нажмите на месяц, чтобы увидеть его планы
            </span>
          </header>
          <PlanningSummaryTimeline
            summary={summary}
            events={events}
            selected={selectedMonth}
            onPickMonth={setPickedMonth}
          />
        </section>
      ) : null}

      {!contentFallback ? (
        <div className="grid gap-4 md:gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className={cardClassName}>
            <h3 className="text-sm font-semibold text-zinc-800">События</h3>
            <PlanningSummaryEvents
              events={summary.events}
              onOpenEvent={onOpenEvent}
              onEditEvent={onEditEvent}
              onDeleteEvent={onDeleteEvent}
              onToggleForecast={onToggleForecast}
              pendingForecastEventId={pendingForecastEventId}
              error={eventsError}
              isLoading={isEventsLoading}
              onRetry={onRetryEvents}
            />
          </section>
          <section className={cn(cardClassName, 'flex flex-col')}>
            <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-sm font-semibold text-zinc-800">
                Накопления после планов
              </h3>
              <span className="text-xs text-zinc-500">на конец месяца</span>
            </header>
            <PlanningSummarySavings
              summary={summary}
              selectedMonth={selectedMonth?.month}
            />
          </section>
        </div>
      ) : null}
    </div>
  )
})

import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

import type { PlannedEvent } from '@/entities/planned-event/model/types'
import { formatMoneyWithRub } from '@/shared/lib/format'
import { useElementHeight } from '@/shared/lib/useElementHeight'
import { cn } from '@/shared/lib/utils'

import {
  EMPTY_FUNDING_SOURCES,
  type PlanningSummary,
  type PlanningSummaryMonth,
} from '../lib/buildPlanningSummary'
import {
  FUNDING_SOURCES,
  formatCompactAmount,
} from '../lib/planningSummaryFormat'
import { PlanningSummaryPlanRow } from './PlanningSummaryPlanRow'

const BAR_AREA_HEIGHT_PX = 160

type PlanningSummaryTimelineProps = {
  summary: PlanningSummary
  events: readonly PlannedEvent[]
  selected: PlanningSummaryMonth | undefined
  onPickMonth: (month: string) => void
}

function MonthBar({
  month,
  max,
  isBigPlan,
  selected,
  onSelect,
}: {
  month: PlanningSummaryMonth
  max: number
  isBigPlan: (amount: number) => boolean
  selected: boolean
  onSelect: () => void
}) {
  const bigPlan = month.plans.find((plan) => isBigPlan(plan.amount))
  const segments = FUNDING_SOURCES.filter(({ key }) => month.sources[key] > 0)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${month.label}: ${formatMoneyWithRub(month.total)}`}
      className={cn(
        'group flex min-w-11 flex-1 flex-col items-center gap-1.5 rounded-xl px-1 pt-2 pb-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        'motion-safe:transition-colors motion-safe:duration-200 motion-safe:ease-out',
        selected ? 'bg-violet-50' : 'hover:bg-zinc-50',
      )}
    >
      <div
        className="flex w-full flex-col items-center justify-end"
        style={{ height: BAR_AREA_HEIGHT_PX }}
      >
        {month.total > 0 ? (
          <span className="mb-1 text-[11px] font-semibold text-zinc-700 tabular-nums">
            {formatCompactAmount(month.total)}
          </span>
        ) : null}
        <div
          className="flex w-full max-w-8 flex-col-reverse gap-0.5 overflow-hidden rounded-t-md transition-[height] duration-300 ease-out motion-reduce:transition-none"
          style={{
            height:
              max > 0 ? (month.total / max) * (BAR_AREA_HEIGHT_PX - 20) : 0,
          }}
        >
          {segments.map(({ key, className }) => (
            <span
              key={key}
              className={cn(className, 'transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none')}
              style={{ flexGrow: month.sources[key] }}
            />
          ))}
        </div>
        {month.deficit > 0 ? (
          <TriangleAlert className="mt-1 size-3.5 text-amber-600" aria-label="Дефицит пула" />
        ) : null}
      </div>
      <span
        className={cn(
          'text-xs motion-safe:transition-[color,font-weight] motion-safe:duration-200 motion-safe:ease-out',
          selected ? 'font-semibold text-violet-700' : 'text-zinc-500',
        )}
      >
        {month.label.slice(0, 3).toLowerCase()}
      </span>
      <span className="line-clamp-2 min-h-7 w-full text-center text-[10.5px] leading-3.5 text-zinc-500">
        {bigPlan?.title ?? ''}
      </span>
    </button>
  )
}

function MonthDetails({ month, children }: { month: string; children: ReactNode }) {
  const { ref, height } = useElementHeight<HTMLDivElement>()

  return (
    <div
      className="box-content overflow-clip border-t border-zinc-100 motion-safe:transition-[height] motion-safe:duration-250 motion-safe:ease-out"
      style={{ height }}
    >
      <div ref={ref}>
        <div
          key={month}
          className="space-y-1 pt-3 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200 motion-safe:ease-out"
        >
          {children}
        </div>
      </div>
    </div>
  )
}

export function PlanningSummaryTimeline({
  summary,
  events,
  selected,
  onPickMonth,
}: PlanningSummaryTimelineProps) {
  const rows = selected
    ? [
        ...selected.plans.map((plan) => ({ plan, excluded: false })),
        ...selected.excludedPlans.map((plan) => ({ plan, excluded: true })),
      ]
    : []
  const max = Math.max(...summary.months.map((month) => month.total))
  const isBigPlan = (amount: number) =>
    summary.bigPlanThreshold > 0 && amount >= summary.bigPlanThreshold
  const eventTitleById = new Map(events.map((event) => [event.id, event.title]))

  return (
    <div className="space-y-4">
      <div className="-mx-1 overflow-x-auto" data-carousel-no-swipe>
        <div className="flex min-w-max gap-0.5 px-1 md:min-w-0">
          {summary.months.map((month) => (
            <MonthBar
              key={month.month}
              month={month}
              max={max}
              isBigPlan={isBigPlan}
              selected={month.month === selected?.month}
              onSelect={() => onPickMonth(month.month)}
            />
          ))}
        </div>
      </div>

      {selected ? (
        <MonthDetails month={selected.month}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h4 className="text-sm font-semibold text-zinc-800">
              {selected.label} ·{' '}
              <span className="tabular-nums">
                {formatMoneyWithRub(selected.total)}
              </span>
            </h4>
            {selected.deficit > 0 ? (
              <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs text-amber-700">
                <TriangleAlert className="size-3.5" aria-hidden />
                Дефицит пула {formatMoneyWithRub(selected.deficit)}
              </span>
            ) : null}
          </div>
          {rows.length > 0 ? (
            <ul className="divide-y divide-zinc-50">
              {rows.map(({ plan, excluded }) => (
                <PlanningSummaryPlanRow
                  key={plan.id}
                  plan={plan}
                  sources={
                    summary.planSources.get(plan.id) ?? EMPTY_FUNDING_SOURCES
                  }
                  isBig={!excluded && isBigPlan(plan.amount)}
                  excluded={excluded}
                  eventTitle={
                    plan.event_id ? eventTitleById.get(plan.event_id) : undefined
                  }
                />
              ))}
            </ul>
          ) : (
            <p className="py-2 text-sm text-zinc-500">
              В этом месяце предстоящих планов нет.
            </p>
          )}
        </MonthDetails>
      ) : null}
    </div>
  )
}

import type { ReactNode } from 'react'

import { formatAmount } from '@/shared/lib/format'
import { useElementHeight } from '@/shared/lib/useElementHeight'
import { cn } from '@/shared/lib/utils'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui'

import {
  OUTCOME_HORIZONS,
  type OutcomeHorizon,
  type PlanningOutcome,
} from '../lib/planningOutcomeTypes'

export type PlanningOutcomeForecastProps = {
  outcome: PlanningOutcome
  onHorizonChange: (horizon: OutcomeHorizon) => void
  contentFallback?: ReactNode
  className?: string
}

export function OutcomeHorizonSelector({
  value,
  onChange,
}: {
  value: OutcomeHorizon
  onChange: (horizon: OutcomeHorizon) => void
}) {
  return (
    <Tabs
      value={String(value)}
      onValueChange={(next) => onChange(Number(next) as OutcomeHorizon)}
      aria-label="Горизонт прогноза"
    >
      <TabsList>
        {OUTCOME_HORIZONS.map((horizon) => (
          <TabsTrigger
            key={horizon}
            value={String(horizon)}
            className="px-2.5 text-xs tabular-nums duration-200 ease-out motion-reduce:transition-none"
          >
            {horizon} мес
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

function OutcomeTrajectory({
  months,
}: {
  months: PlanningOutcome['months']
}) {
  const { ref, height } = useElementHeight<HTMLTableElement>()

  return (
    <div
      className="box-content overflow-hidden rounded-xl border border-zinc-200 motion-safe:transition-[height] motion-safe:duration-300 motion-safe:ease-in-out"
      style={{ height }}
    >
      <table ref={ref} className="w-full table-fixed text-sm wrap-anywhere">
        <thead>
          <tr className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500">
            <th className="w-20 px-1.5 py-2 text-left font-medium sm:w-[30%] sm:px-3">
              Месяц
            </th>
            <th className="px-1.5 py-2 text-right font-medium sm:px-3">Свободный пул</th>
            <th className="px-1.5 py-2 text-right font-medium sm:px-3">Накопления</th>
          </tr>
        </thead>
        <tbody>
          {months.map((point) => (
            <tr
              key={point.month}
              className={cn(
                'border-b border-zinc-100 last:border-b-0',
                'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200',
                point.deficit > 0 && 'bg-rose-50/60',
              )}
            >
              <td className="px-1.5 py-2 text-left text-zinc-600 sm:px-3">
                {point.label}
              </td>
              <td
                className={cn(
                  'px-1.5 py-2 text-right tabular-nums sm:px-3',
                  point.deficit > 0
                    ? 'font-semibold text-rose-600'
                    : 'text-zinc-800',
                )}
              >
                {formatAmount(point.projectedFree)}
              </td>
              <td className="px-1.5 py-2 text-right tabular-nums text-zinc-800 sm:px-3">
                {formatAmount(point.savingsBalance)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PlanningOutcomeForecast({
  outcome,
  onHorizonChange,
  contentFallback,
  className,
}: PlanningOutcomeForecastProps) {
  return (
    <section
      className={cn(
        'space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5',
        className,
      )}
    >
      <header className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-zinc-800">
          Прогноз по месяцам
        </h3>
        <OutcomeHorizonSelector value={outcome.horizon} onChange={onHorizonChange} />
      </header>

      {contentFallback ?? (
        <div>
          <div
            className={cn(
              'coffer-collapse grid',
              outcome.hasDeficit
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0',
            )}
            aria-hidden={!outcome.hasDeficit}
          >
            <div className="min-h-0 overflow-hidden">
              <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
                На горизонте прогнозируется дефицит свободного пула — план трат
                превышает ликвидность.
              </p>
            </div>
          </div>
          <OutcomeTrajectory months={outcome.months} />
        </div>
      )}
    </section>
  )
}

import { useCallback, useMemo, useState } from 'react'
import { getNextPeriodMonth } from '@coffer/shared'
import type { ForecastMonth, MonthBudgetProjection } from '@/processes/forecasting'

import { formatPlanningPeriodLabel } from '@/entities/budget'
import { usePrefetchBudgetMonth } from '@/entities/budget-month/api/usePrefetchBudgetMonth'
import {
  usePeriodLedgerSummaryQuery,
  usePrefetchPeriodLedgerSummary,
} from '@/entities/period-ledger-summary'
import { filterExpenseCategories } from '@/entities/category/lib/filterExpenseCategories'
import { isSavingsCategory } from '@/entities/category/lib/categoryKind'
import { buildProjectedIncomes } from '@/entities/income/lib/projectRecurringIncome'
import { useIsMobile } from '@/shared/hooks/use-mobile'
import { useCarouselTabs } from '@/shared/hooks/useCarouselTabs'
import {
  DEFAULT_OUTCOME_HORIZON_DESKTOP,
  DEFAULT_OUTCOME_HORIZON_MOBILE,
  OUTCOME_HORIZONS,
  type OutcomeHorizon,
  type PlanningOutcome,
  type PlanningOutcomeMonth,
} from '@/widgets/planning-outcome-forecast'
import {
  buildPlanningSummary,
  DEFAULT_SUMMARY_HORIZON,
} from '@/widgets/planning-summary'
import {
  fullReserveMutationArgs,
  unreservePlannedExpenseMutationArgs,
} from '@/entities/planned-expense/lib/fullReserveMutationArgs'
import { sumEnvelopeCommitments } from '@/entities/planned-expense/lib/plannedExpenseCommitmentRows'
import { useAllocationRulesQuery } from '@/entities/allocation-rule/api/useAllocationRulesQuery'
import { usePlannedExpensesQuery } from '@/entities/planned-expense/api/usePlannedExpensesQuery'
import { usePlannedEventsQuery } from '@/entities/planned-event/api/usePlannedEventsQuery'
import { useUpdatePlannedEventMutation } from '@/entities/planned-event/api/useUpdatePlannedEventMutation'
import { filterForecastPlans } from '@/entities/planned-event/lib/filterForecastPlans'
import type { PlannedEvent } from '@/entities/planned-event/model/types'
import { useDeletePlannedExpenseMutation } from '@/entities/planned-expense/api/useDeletePlannedExpenseMutation'
import { usePlannedExpenseStatusMutation } from '@/entities/planned-expense/api/usePlannedExpenseStatusMutation'
import { useUnfinishPlannedExpenseMutation } from '@/entities/planned-expense/api/useUnfinishPlannedExpenseMutation'
import { buildPlanningTimelineMonths } from '@/entities/planned-expense/lib/buildPlanningTimelineMonths'
import {
  collectPlannedExpenseSwatchesByPeriodMonth,
  countPlannedExpensesByPeriodMonth,
  filterPlannedExpensesByPeriodMonth,
} from '@/entities/planned-expense/lib/groupPlannedExpensesByPeriodMonth'
import { currentMonthInputValue } from '@/shared/lib/date'
import { getErrorMessage } from '@/shared/lib/errors'

import { buildPlanningForecast } from '../lib/buildPlanningForecast'
import { buildForecastHorizonMonths } from '../lib/buildForecastHorizonMonths'
import {
  buildForecastLeadInMonths,
  resolveForecastAnchorMonth,
  resolveForecastAnchorSummary,
} from '../lib/forecastAnchor'
import { buildSavingsTrajectory } from '../lib/buildSavingsTrajectory'
import { hasLinkedForecastPlans } from '../lib/hasLinkedForecastPlans'
import { resolvePlannedExpenseAvailableFunds } from '../lib/resolvePlannedExpenseAvailableFunds'
import { PLANNING_ANCHOR_SUMMARY_ERROR_MESSAGE } from '../lib/planningPageCopy'
import { PLANNING_TABS } from '../lib/planningTabs'
import { usePlanningPeriodBudget } from './usePlanningPeriodBudget'

const EMPTY_PLANNED_EXPENSES: readonly [] = []
const EMPTY_EVENTS: readonly [] = []

function forecastMonthToProjection(
  month: ForecastMonth,
): MonthBudgetProjection {
  return {
    available: month.openingBalance,
    spentTotal: 0,
    plannedTotal: month.planned,
    reservedTotal: month.reserved,
    commitmentTotal: month.planned + month.reserved,
    projectedFree: month.projectedFree,
    expectedEnvelopeAllocation: month.expectedEnvelopeAllocation,
  }
}

export function usePlanningPage() {
  const [pickedPeriodMonth, setPickedPeriodMonth] = useState<string | null>(null)
  const isMobile = useIsMobile()
  const [pickedOutcomeHorizon, setOutcomeHorizon] =
    useState<OutcomeHorizon | null>(null)
  const [summaryHorizon, setSummaryHorizon] = useState<OutcomeHorizon>(
    DEFAULT_SUMMARY_HORIZON,
  )
  const outcomeHorizon =
    pickedOutcomeHorizon ??
    (isMobile ? DEFAULT_OUTCOME_HORIZON_MOBILE : DEFAULT_OUTCOME_HORIZON_DESKTOP)
  const {
    setCarouselApi: setTabsCarouselApi,
    activeIndex: activeTabIndex,
    selectSlide: selectTabSlide,
  } = useCarouselTabs(PLANNING_TABS.length)
  const activeTabId = PLANNING_TABS[activeTabIndex]?.id ?? PLANNING_TABS[0].id
  const currentCalendarMonth = currentMonthInputValue()
  const periodMonth = pickedPeriodMonth ?? currentCalendarMonth
  usePrefetchBudgetMonth(periodMonth)
  usePrefetchPeriodLedgerSummary(periodMonth)
  // Планируют вперёд: греем сводку следующих месяцев, чтобы переключение было без спиннера.
  // Budget month не префетчим — fetchOrOpenBudgetMonth открывает месяц на сервере.
  const nextPeriodMonth = getNextPeriodMonth(periodMonth)
  usePrefetchPeriodLedgerSummary(nextPeriodMonth)
  usePrefetchPeriodLedgerSummary(
    nextPeriodMonth && getNextPeriodMonth(nextPeriodMonth),
  )
  const plannedQuery = usePlannedExpensesQuery()
  const allocationRulesQuery = useAllocationRulesQuery()
  const statusMutation = usePlannedExpenseStatusMutation()
  const deletePlanMutation = useDeletePlannedExpenseMutation()
  const unfinishMutation = useUnfinishPlannedExpenseMutation()
  const eventsQuery = usePlannedEventsQuery()
  const eventUpdate = useUpdatePlannedEventMutation()
  const eventDetailsUpdate = useUpdatePlannedEventMutation()
  const { mutate: updateEvent } = eventUpdate

  const allPlanned = plannedQuery.data ?? EMPTY_PLANNED_EXPENSES
  const events = eventsQuery.data ?? EMPTY_EVENTS
  const forecastPlans = useMemo(
    () => filterForecastPlans(allPlanned, events),
    [allPlanned, events],
  )
  const setEventForecast = useCallback(
    (event: PlannedEvent) =>
      updateEvent({
        id: event.id,
        payload: { include_in_forecast: event.include_in_forecast === false },
      }),
    [updateEvent],
  )

  const { refetch: refetchEvents } = eventsQuery
  const retryEvents = useCallback(() => void refetchEvents(), [refetchEvents])
  const eventsUnavailable = eventsQuery.data === undefined
  const eventsLoadStatus = eventsUnavailable
    ? eventsQuery.isError && !eventsQuery.isFetching
      ? 'error'
      : 'loading'
    : undefined
  const isPlansLoading = plannedQuery.isPending && plannedQuery.data === undefined

  const periodPlanned = useMemo(
    () => filterPlannedExpensesByPeriodMonth(allPlanned, periodMonth),
    [allPlanned, periodMonth],
  )

  const envelopeCommitments = useMemo(
    () =>
      sumEnvelopeCommitments(
        filterPlannedExpensesByPeriodMonth(forecastPlans, periodMonth),
      ),
    [forecastPlans, periodMonth],
  )

  const { core, periodBudget, isBudgetLoading, isBudgetError } =
    usePlanningPeriodBudget(periodMonth, periodPlanned)

  const operationalSummary = periodBudget.operationalSummary

  // Цепочки прогноза стартуют от факта текущего месяца, а не от сводки выбранного будущего.
  // От якоря нужны только available и inReserve — их даёт серверная сводка, без расчёта конвертов.
  // Якорь = выбранный месяц → сводка страницы (тот же запрос из кэша).
  const anchorMonth = resolveForecastAnchorMonth(periodMonth, currentCalendarMonth)
  const isAnchorSelectedMonth = anchorMonth === periodMonth
  const anchorLedgerSummaryQuery = usePeriodLedgerSummaryQuery(anchorMonth)
  const anchorLedgerSummary = resolveForecastAnchorSummary(
    anchorLedgerSummaryQuery.data,
    anchorMonth,
  )
  const anchorAvailable = isAnchorSelectedMonth
    ? operationalSummary.available
    : (anchorLedgerSummary?.available ?? 0)
  const anchorInReserve = isAnchorSelectedMonth
    ? operationalSummary.inReserve
    : (anchorLedgerSummary?.inReserve ?? 0)
  const leadInMonths = useMemo(
    () => buildForecastLeadInMonths(anchorMonth, periodMonth),
    [anchorMonth, periodMonth],
  )
  // Нужна отдельная сводка якоря, а её ещё нет: загрузка или ошибка.
  const isAnchorPending = !isAnchorSelectedMonth && anchorLedgerSummary == null
  const isAnchorError = isAnchorPending && anchorLedgerSummaryQuery.isError
  const isAnyBudgetLoading =
    isBudgetLoading || (isAnchorPending && !anchorLedgerSummaryQuery.isError)
  const isAnyBudgetError = isBudgetError || isAnchorError
  const forecastEventsStatus = (throughMonth: string) =>
    eventsLoadStatus &&
    hasLinkedForecastPlans(allPlanned, anchorMonth, throughMonth)
      ? eventsLoadStatus
      : undefined

  const timelineMonths = useMemo(
    () => buildPlanningTimelineMonths(periodMonth),
    [periodMonth],
  )
  const forecastMonths = useMemo(
    () => timelineMonths.filter((month) => month >= periodMonth),
    [periodMonth, timelineMonths],
  )
  // Один набор прогнозных доходов для всех цепочек: lead-in + максимальный горизонт
  // покрывает и таймлайн, и прогноз конвертов, и любой выбранный горизонт итогов.
  const projectedIncomes = useMemo(
    () =>
      buildProjectedIncomes(
        [
          ...leadInMonths,
          ...buildForecastHorizonMonths(
            periodMonth,
            Math.max(...OUTCOME_HORIZONS),
          ),
        ],
        core.incomes,
        currentCalendarMonth,
      ),
    [core.incomes, currentCalendarMonth, leadInMonths, periodMonth],
  )
  const forecast = useMemo(
    () =>
      buildPlanningForecast({
        months: forecastMonths,
        leadInMonths,
        incomes: projectedIncomes,
        plannedExpenses: forecastPlans,
        rules: allocationRulesQuery.data ?? [],
        initialAvailable: anchorAvailable,
      }),
    [
      forecastPlans,
      allocationRulesQuery.data,
      anchorAvailable,
      forecastMonths,
      leadInMonths,
      projectedIncomes,
    ],
  )
  const forecastMonth = forecast.months.find(
    (month) => month.month === periodMonth,
  )
  const projection = useMemo(
    () =>
      forecastMonth
        ? forecastMonthToProjection(forecastMonth)
        : {
            available: operationalSummary.available,
            spentTotal: 0,
            plannedTotal: operationalSummary.plannedTotal,
            reservedTotal: operationalSummary.reservedTotal,
            commitmentTotal:
              operationalSummary.plannedTotal + operationalSummary.reservedTotal,
            projectedFree: operationalSummary.projectedFree,
          },
    [
      forecastMonth,
      operationalSummary.available,
      operationalSummary.plannedTotal,
      operationalSummary.projectedFree,
      operationalSummary.reservedTotal,
    ],
  )

  const periodLabels = useMemo(() => {
    const months = timelineMonths
    return Object.fromEntries(
      months.map((month) => [month, formatPlanningPeriodLabel(month)]),
    )
  }, [timelineMonths])

  const itemCounts = useMemo(
    () => countPlannedExpensesByPeriodMonth(allPlanned),
    [allPlanned],
  )
  const itemSwatches = useMemo(
    () => collectPlannedExpenseSwatchesByPeriodMonth(allPlanned),
    [allPlanned],
  )

  const expenseCategories = useMemo(
    () => filterExpenseCategories(core.categories),
    [core.categories],
  )
  const savingsCategories = useMemo(
    () => core.categories.filter((category) => isSavingsCategory(category.type)),
    [core.categories],
  )
  const savingsCategoryIds = useMemo(
    () => new Set(savingsCategories.map((category) => category.id)),
    [savingsCategories],
  )

  const resolveAvailableFunds = useCallback(
    (planPeriodMonth: string, excludePlanId: string | null) => {
      const horizon = Math.max(...OUTCOME_HORIZONS)
      const months = buildForecastHorizonMonths(planPeriodMonth, horizon)
      if (
        eventsUnavailable &&
        hasLinkedForecastPlans(
          allPlanned,
          anchorMonth,
          months.at(-1) ?? planPeriodMonth,
          excludePlanId,
        )
      ) {
        return null
      }

      return resolvePlannedExpenseAvailableFunds({
        periodMonth: planPeriodMonth,
        anchorMonth,
        horizon,
        incomes: buildProjectedIncomes(
          [
            ...buildForecastLeadInMonths(anchorMonth, planPeriodMonth),
            ...months,
          ],
          core.incomes,
          currentCalendarMonth,
        ),
        rules: allocationRulesQuery.data ?? [],
        plannedExpenses: forecastPlans,
        excludePlanId,
        savingsCategoryIds,
        initialAvailable: anchorAvailable,
        initialSavings: anchorInReserve,
      })
    },
    [
      forecastPlans,
      allPlanned,
      eventsUnavailable,
      allocationRulesQuery.data,
      anchorAvailable,
      anchorInReserve,
      anchorMonth,
      core.incomes,
      currentCalendarMonth,
      savingsCategoryIds,
    ],
  )

  // «Прогноз» и «Сводка» — одна цепочка на больший из горизонтов, каждая
  // вкладка берёт свой префикс: текущий месяц + N следующих.
  const chainHorizon = Math.max(outcomeHorizon, summaryHorizon)
  const outcomeChainMonths = useMemo((): PlanningOutcomeMonth[] => {
    const horizonMonths = buildForecastHorizonMonths(periodMonth, chainHorizon)
    const rules = allocationRulesQuery.data ?? []

    const outcomeForecast = buildPlanningForecast({
      months: horizonMonths,
      leadInMonths,
      incomes: projectedIncomes,
      plannedExpenses: forecastPlans,
      rules,
      initialAvailable: anchorAvailable,
    })
    const savingsTrajectory = buildSavingsTrajectory({
      months: horizonMonths,
      leadInMonths,
      incomes: projectedIncomes,
      rules,
      plannedExpenses: forecastPlans,
      savingsCategoryIds,
      initialBalance: anchorInReserve,
    })

    return outcomeForecast.months.map((forecastMonthPoint, index) => ({
      month: forecastMonthPoint.month,
      label: formatPlanningPeriodLabel(forecastMonthPoint.month),
      income: forecastMonthPoint.income,
      projectedFree: forecastMonthPoint.projectedFree,
      savingsBalance: savingsTrajectory[index]?.balance ?? 0,
      deficit: forecastMonthPoint.deficit,
    }))
  }, [
    forecastPlans,
    allocationRulesQuery.data,
    anchorAvailable,
    anchorInReserve,
    chainHorizon,
    leadInMonths,
    periodMonth,
    projectedIncomes,
    savingsCategoryIds,
  ])
  const outcome = useMemo((): PlanningOutcome => {
    const months = outcomeChainMonths.slice(0, outcomeHorizon + 1)
    return {
      horizon: outcomeHorizon,
      hasDeficit: months.some((month) => month.deficit > 0),
      months,
    }
  }, [outcomeChainMonths, outcomeHorizon])

  const summary = useMemo(
    () =>
      buildPlanningSummary({
        outcomeMonths: outcomeChainMonths.slice(0, summaryHorizon + 1),
        plannedExpenses: allPlanned,
        events,
        savingsCategoryIds,
        initialSavingsBalance: anchorInReserve,
      }),
    [
      allPlanned,
      anchorInReserve,
      events,
      savingsCategoryIds,
      outcomeChainMonths,
      summaryHorizon,
    ],
  )

  return {
    periodMonth,
    setPeriodMonth: (nextPeriodMonth: string) =>
      setPickedPeriodMonth(nextPeriodMonth),
    outcome,
    setOutcomeHorizon,
    summary,
    summaryHorizon,
    setSummaryHorizon,
    events,
    isEventsLoading: eventsLoadStatus === 'loading',
    retryEvents,
    canRetryEvents: eventsQuery.isError && !eventsQuery.isFetching,
    forecastEventsStatus,
    setEventForecast,
    eventDetailsUpdate,
    pendingForecastEventId: eventUpdate.isPending
      ? eventUpdate.variables.id
      : undefined,
    eventsError: eventUpdate.isError
      ? getErrorMessage(
          eventUpdate.error,
          'Не удалось изменить участие события в прогнозе',
        )
      : eventsQuery.isError
        ? getErrorMessage(eventsQuery.error, 'Не удалось загрузить события')
        : null,
    setTabsCarouselApi,
    activeTabId,
    selectTabSlide,
    periodLabel: operationalSummary.periodLabel,
    periodPlanned,
    allPlanned,
    savingsCategoryIds,
    plansError: plannedQuery.error,
    projection,
    envelopeCommitments,
    // Будущий месяц: суммы — прогноз по цепочке от факта текущего, а не факт.
    isFuturePeriod: !isAnchorSelectedMonth,
    // Накопления будущего месяца — на конец месяца (первая точка траектории итогов = periodMonth).
    savingsTotal: isAnchorSelectedMonth
      ? operationalSummary.inReserve
      : (outcome.months[0]?.savingsBalance ?? anchorInReserve),
    forecast,
    forecastMonth,
    forecastMetadata: forecast.metadata,
    expectedIncomeTotal: forecastMonth?.income ?? 0,
    periodLabels,
    itemCounts,
    itemSwatches,
    expenseCategories,
    savingsCategories,
    resolveAvailableFunds,
    reserve: (id: string) => statusMutation.mutate(fullReserveMutationArgs(id)),
    deletePlan: (id: string) => deletePlanMutation.mutate(id),
    unreserve: (id: string) =>
      statusMutation.mutate(unreservePlannedExpenseMutationArgs(id)),
    unfinish: (id: string) => unfinishMutation.mutate(id),
    pendingStatusMutation: statusMutation.isPending
      ? statusMutation.variables
      : undefined,
    pendingDeletePlanId: deletePlanMutation.isPending
      ? deletePlanMutation.variables
      : undefined,
    pendingUnfinishId: unfinishMutation.isPending
      ? unfinishMutation.variables
      : undefined,
    isPlansLoading,
    isRulesLoading:
      allocationRulesQuery.isPending &&
      allocationRulesQuery.data === undefined,
    isBudgetLoading: isAnyBudgetLoading,
    isBudgetError: isAnyBudgetError,
    // Сводка выбранного месяца загрузилась, а якоря — нет: ошибка про текущий месяц.
    budgetErrorMessage:
      !isBudgetError && isAnchorError
        ? PLANNING_ANCHOR_SUMMARY_ERROR_MESSAGE
        : undefined,
    isForecastLoading:
      isAnyBudgetLoading ||
      isPlansLoading ||
      (allocationRulesQuery.isPending &&
        allocationRulesQuery.data === undefined),
    isLoading:
      (plannedQuery.isPending && plannedQuery.data === undefined) ||
      (allocationRulesQuery.isPending &&
        allocationRulesQuery.data === undefined) ||
      isAnyBudgetLoading,
  }
}

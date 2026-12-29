import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BudgetMonthService } from '../budget/budget-month.service';
import { BudgetProjectorService } from '../budget/budget-projector.service';
import { Prisma } from '../generated/prisma/client';
import { PlannedEventService } from '../planned-event/planned-event.service';
import { PrismaService } from '../prisma/prisma.service';
import { TransferService } from '../transfer/transfer.service';
import { PlannedExpenseService } from './planned-expense.service';

describe('PlannedExpenseService — доля из накоплений', () => {
  let service: PlannedExpenseService;
  type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;
  const asyncMock = () => jest.fn<(...args: unknown[]) => Promise<unknown>>();
  let prisma: {
    $transaction: AsyncMock;
    transfer: { create: AsyncMock };
    category: { findUnique: AsyncMock; findMany: AsyncMock };
    budgetMonth: { findUnique: AsyncMock; findMany: AsyncMock };
    plannedExpense: {
      create: AsyncMock;
      findFirst: AsyncMock;
      findMany: AsyncMock;
      update: AsyncMock;
    };
    expense: { create: AsyncMock; delete: AsyncMock; findFirst: AsyncMock };
    plannedEvent: { findFirst: AsyncMock };
  };
  let prepareTransfer: AsyncMock;
  let transferRemove: AsyncMock;
  let onExpenseRemoved: AsyncMock;
  let onExpenseCreated: AsyncMock;
  let onTransferCreated: AsyncMock;

  const budgetMonth = { id: 'bm-1', year: 2026, month: 7, status: 'OPEN' };
  const categories: Record<string, { id: string; type: string }> = {
    trip: { id: 'trip', type: 'expense' },
    savings: { id: 'savings', type: 'savings' },
  };

  const createDto = {
    title: 'Поездка',
    amount: 100_000,
    planned_date: '2026-07-10',
    category_id: 'trip',
    savings_category_id: 'savings',
    savings_amount: 30_000,
  };

  beforeEach(async () => {
    prisma = {
      $transaction: asyncMock().mockImplementation((writes) =>
        Promise.all(writes as Promise<unknown>[]),
      ),
      transfer: { create: asyncMock().mockResolvedValue({ id: 'transfer-1' }) },
      category: { findUnique: asyncMock(), findMany: asyncMock() },
      budgetMonth: { findUnique: asyncMock(), findMany: asyncMock() },
      plannedExpense: {
        create: asyncMock(),
        findFirst: asyncMock(),
        findMany: asyncMock(),
        update: asyncMock(),
      },
      expense: {
        create: asyncMock(),
        delete: asyncMock(),
        findFirst: asyncMock(),
      },
      plannedEvent: { findFirst: asyncMock() },
    };
    prisma.category.findUnique.mockImplementation((args) => {
      const id = (args as { where: { id: string } }).where.id;
      return Promise.resolve(categories[id] ?? null);
    });
    prisma.category.findMany.mockResolvedValue([]);
    prisma.budgetMonth.findUnique.mockResolvedValue(budgetMonth);
    prisma.budgetMonth.findMany.mockResolvedValue([budgetMonth]);
    prisma.plannedExpense.create.mockImplementation((args) =>
      Promise.resolve({ id: 'plan-1', ...(args as { data: object }).data }),
    );
    prisma.expense.create.mockResolvedValue({ id: 'expense-1' });
    prisma.plannedExpense.update.mockResolvedValue({ id: 'plan-1' });
    prepareTransfer = asyncMock();
    prepareTransfer.mockResolvedValue({ amount: 20_000 });
    onExpenseCreated = asyncMock();
    onTransferCreated = asyncMock();
    transferRemove = asyncMock();
    onExpenseRemoved = asyncMock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlannedExpenseService,
        PlannedEventService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: BudgetMonthService,
          useValue: { ensurePeriodOpen: asyncMock() },
        },
        {
          provide: BudgetProjectorService,
          useValue: { onExpenseCreated, onExpenseRemoved, onTransferCreated },
        },
        {
          provide: TransferService,
          useValue: { prepareCreate: prepareTransfer, remove: transferRemove },
        },
      ],
    }).compile();

    service = module.get(PlannedExpenseService);
  });

  it('сохраняет разбивку при создании', async () => {
    await service.create('user-1', createDto);

    expect(prisma.plannedExpense.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        savings_category_id: 'savings',
        savings_amount: 30_000,
      }) as unknown,
    });
  });

  it('привязывает план к событию пользователя', async () => {
    prisma.plannedEvent.findFirst.mockResolvedValue({ id: 'event-1' });

    await service.create('user-1', { ...createDto, event_id: 'event-1' });

    expect(prisma.plannedEvent.findFirst).toHaveBeenCalledWith({
      where: { id: 'event-1', user_id: 'user-1' },
    });
    expect(prisma.plannedExpense.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ event_id: 'event-1' }) as unknown,
    });
  });

  it('отклоняет чужое или несуществующее событие', async () => {
    prisma.plannedEvent.findFirst.mockResolvedValue(null);

    await expect(
      service.create('user-1', { ...createDto, event_id: 'event-x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('отклоняет долю больше суммы плана', async () => {
    await expect(
      service.create('user-1', { ...createDto, savings_amount: 150_000 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('отклоняет источник, который не конверт накоплений', async () => {
    await expect(
      service.create('user-1', {
        ...createDto,
        category_id: undefined,
        savings_category_id: 'trip',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('при проведении переводит долю из накоплений в конверт расхода', async () => {
    prisma.plannedExpense.findFirst.mockResolvedValue({
      id: 'plan-1',
      status: 'RESERVED',
      reserved_amount: '100000',
      category_id: 'trip',
      savings_category_id: 'savings',
      savings_amount: '30000',
      budget_month_id: 'bm-1',
      description: null,
    });

    await service.finish('plan-1', 'user-1', {
      amount: 20_000,
      date: '2026-07-12',
    });

    expect(prisma.$transaction).toHaveBeenCalledWith([
      prisma.transfer.create.mock.results[0].value,
      prisma.expense.create.mock.results[0].value,
      prisma.plannedExpense.update.mock.results[0].value,
    ]);
    expect(onExpenseCreated).toHaveBeenCalledTimes(1);
    expect(onTransferCreated).toHaveBeenCalledTimes(1);
    // Доля не больше фактической суммы расхода.
    expect(prepareTransfer).toHaveBeenCalledWith('user-1', {
      from_category_id: 'savings',
      to_category_id: 'trip',
      amount: 20_000,
      period_month: '2026-07-01',
    });
    expect(prisma.plannedExpense.update).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: 'plan-1',
        status: 'RESERVED',
        AND: { completed_expense_id: null },
      }) as unknown,
      data: expect.objectContaining({
        savings_amount: 20_000,
        completed_expense_id: (
          prisma.expense.create.mock.calls[0][0] as { data: { id: string } }
        ).data.id,
        completed_transfer_id: (
          prisma.transfer.create.mock.calls[0][0] as { data: { id: string } }
        ).data.id,
      }) as unknown,
    });
  });

  it('без описания в запросе подставляет название плана в описание расхода', async () => {
    prisma.plannedExpense.findFirst.mockResolvedValue({
      id: 'plan-1',
      status: 'RESERVED',
      reserved_amount: '100000',
      category_id: 'trip',
      savings_category_id: null,
      savings_amount: '0',
      budget_month_id: 'bm-1',
      title: 'Отпуск',
      description: 'билеты',
    });

    await service.finish('plan-1', 'user-1', {
      amount: 20_000,
      date: '2026-07-12',
    });

    expect(prisma.expense.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        description: 'Отпуск — билеты',
      }) as unknown,
    });
  });

  const completedPlan = {
    id: 'plan-1',
    status: 'COMPLETED',
    amount: '100000',
    reserved_amount: '0',
    category_id: 'trip',
    savings_category_id: 'savings',
    savings_amount: '30000',
    budget_month_id: 'bm-1',
    completed_expense_id: null,
    completed_transfer_id: 'transfer-1',
  };

  it('расход удалён вручную — возвращает перевод из накоплений и план в резерв', async () => {
    prisma.plannedExpense.findMany.mockResolvedValue([{ ...completedPlan }]);
    transferRemove.mockResolvedValue({ id: 'transfer-1' });

    await service.findAll('user-1');
    await new Promise((resolve) => setImmediate(resolve));

    expect(transferRemove).toHaveBeenCalledWith('transfer-1', 'user-1');
    expect(prisma.plannedExpense.update).toHaveBeenCalledWith({
      where: { id: 'plan-1' },
      data: expect.objectContaining({
        status: 'RESERVED',
        completed_transfer_id: null,
      }) as unknown,
    });
  });

  it('при сбое создания расхода проекции транзакции не применяются', async () => {
    prisma.plannedExpense.findFirst.mockResolvedValue({
      ...completedPlan,
      status: 'RESERVED',
      reserved_amount: '100000',
      completed_transfer_id: null,
      description: null,
    });
    prisma.expense.create.mockRejectedValue(new Error('pooler timeout'));
    transferRemove.mockResolvedValue({ id: 'transfer-1' });

    await expect(
      service.finish('plan-1', 'user-1', {
        amount: 100_000,
        date: '2026-07-12',
      }),
    ).rejects.toThrow('pooler timeout');
    expect(onTransferCreated).not.toHaveBeenCalled();
    expect(onExpenseCreated).not.toHaveBeenCalled();
    expect(transferRemove).not.toHaveBeenCalled();
  });

  it('смена статуса не проверяет разбивку с удалённым конвертом накоплений', async () => {
    const updatedAt = new Date('2026-07-10T12:00:00Z');
    prisma.plannedExpense.findFirst.mockResolvedValue({
      ...completedPlan,
      status: 'PLANNED',
      amount: '10000',
      updated_at: updatedAt,
      savings_category_id: null,
      planned_date: new Date('2026-07-10'),
      planned_date_end: null,
    });

    await service.update('plan-1', 'user-1', { status: 'RESERVED' });

    expect(prisma.plannedExpense.update).toHaveBeenCalledWith({
      where: { id: 'plan-1', status: 'PLANNED', updated_at: updatedAt },
      data: expect.objectContaining({
        status: 'RESERVED',
        reserved_amount: 10000,
      }) as unknown,
    });
  });

  const reservedPlan = {
    ...completedPlan,
    status: 'RESERVED',
    reserved_amount: '100000',
    completed_transfer_id: null,
    description: null,
  };

  it('при гонке двух проведений применяет проекции только выигравшей транзакции', async () => {
    prisma.plannedExpense.findFirst.mockResolvedValue(reservedPlan);
    prisma.plannedExpense.update
      .mockResolvedValueOnce({ id: 'plan-1' })
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Record not found', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );
    const finish = () =>
      service.finish('plan-1', 'user-1', {
        amount: 100_000,
        date: '2026-07-12',
      });

    const results = await Promise.allSettled([finish(), finish()]);
    expect(results).toContainEqual({
      status: 'rejected',
      reason: expect.any(ConflictException) as unknown,
    });
    expect(onExpenseCreated).toHaveBeenCalledTimes(1);
    expect(onTransferCreated).toHaveBeenCalledTimes(1);
    expect(transferRemove).not.toHaveBeenCalled();
    expect(prisma.expense.delete).not.toHaveBeenCalled();
  });

  it('запоздалое снятие резерва не открывает проведённый план повторно', async () => {
    prisma.plannedExpense.findFirst.mockResolvedValue(completedPlan);
    await expect(
      service.update('plan-1', 'user-1', {
        status: 'PLANNED',
        reserved_amount: 0,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.plannedExpense.update).not.toHaveBeenCalled();
  });

  it.each([
    { amount: 10_000 },
    { category_id: null },
    { reserved_amount: 1_000 },
    { planned_date: '2026-08-03' },
    { planned_date_end: null },
  ])(
    'не применяет правку из старой формы к проведённому плану: %j',
    async (patch) => {
      prisma.plannedExpense.findFirst.mockResolvedValue({
        ...completedPlan,
        amount: '8000',
        savings_category_id: null,
        savings_amount: '0',
        completed_expense_id: 'expense-1',
      });
      await expect(
        service.update('plan-1', 'user-1', patch),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.plannedExpense.update).not.toHaveBeenCalled();
    },
  );

  it('отмена проведения удаляет расход до проекции (каскад читает леджер из БД)', async () => {
    const expense = { id: 'expense-1', category_id: 'trip' };
    prisma.plannedExpense.findFirst.mockResolvedValue({
      ...completedPlan,
      completed_expense_id: 'expense-1',
    });
    prisma.expense.findFirst.mockResolvedValue(expense);
    transferRemove.mockResolvedValue({ id: 'transfer-1' });

    await service.unfinish('plan-1', 'user-1');

    expect(onExpenseRemoved).toHaveBeenCalledWith(prisma, expense);
    expect(prisma.expense.delete.mock.invocationCallOrder[0]).toBeLessThan(
      onExpenseRemoved.mock.invocationCallOrder[0],
    );
  });

  it('расход в сам конверт накоплений проводится без перевода', async () => {
    prisma.plannedExpense.findFirst.mockResolvedValue(reservedPlan);

    await service.finish('plan-1', 'user-1', {
      category_id: 'savings',
      amount: 100_000,
      date: '2026-07-12',
    });

    expect(prepareTransfer).not.toHaveBeenCalled();
  });

  it('у проведённого плана разбивку менять нельзя', async () => {
    prisma.plannedExpense.findFirst.mockResolvedValue({
      ...completedPlan,
      planned_date: new Date('2026-07-10'),
      planned_date_end: null,
    });

    await expect(
      service.update('plan-1', 'user-1', { savings_amount: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { PlannedEventService } from './planned-event.service';

describe('PlannedEventService', () => {
  let service: PlannedEventService;
  type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;
  const asyncMock = () => jest.fn<(...args: unknown[]) => Promise<unknown>>();
  let prisma: {
    $queryRaw: AsyncMock;
    $transaction: AsyncMock;
    plannedEvent: {
      create: AsyncMock;
      findFirst: AsyncMock;
      update: AsyncMock;
      delete: AsyncMock;
    };
    plannedExpense: { deleteMany: AsyncMock };
  };

  beforeEach(async () => {
    prisma = {
      $queryRaw: asyncMock(),
      $transaction: asyncMock(),
      plannedEvent: {
        create: asyncMock(),
        findFirst: asyncMock(),
        update: asyncMock(),
        delete: asyncMock(),
      },
      plannedExpense: { deleteMany: asyncMock() },
    };
    prisma.plannedEvent.create.mockImplementation((args) =>
      Promise.resolve({ id: 'event-1', ...(args as { data: object }).data }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlannedEventService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(PlannedEventService);
  });

  it('создаёт событие с обрезанным названием и иконкой по умолчанию', async () => {
    await service.create('user-1', { title: '  Греция  ' });

    expect(prisma.plannedEvent.create).toHaveBeenCalledWith({
      data: {
        user_id: 'user-1',
        title: 'Греция',
        icon_name: 'gift',
        icon_color: 'purple',
      },
    });
  });

  it('отклоняет пустое название', async () => {
    await expect(
      service.create('user-1', { title: '   ' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([false, true])(
    'сохраняет include_in_forecast = %s без переименования события',
    async (includeInForecast) => {
      prisma.plannedEvent.findFirst.mockResolvedValue({ id: 'event-1' });

      await service.update('event-1', 'user-1', {
        include_in_forecast: includeInForecast,
      });

      expect(prisma.plannedEvent.findFirst).toHaveBeenCalledWith({
        where: { id: 'event-1', user_id: 'user-1' },
      });
      expect(prisma.plannedEvent.update).toHaveBeenCalledWith({
        where: { id: 'event-1' },
        data: {
          title: undefined,
          icon_name: undefined,
          icon_color: undefined,
          include_in_forecast: includeInForecast,
        },
      });
    },
  );

  it('отклоняет строковое значение include_in_forecast', async () => {
    prisma.plannedEvent.findFirst.mockResolvedValue({ id: 'event-1' });

    await expect(
      service.update('event-1', 'user-1', {
        include_in_forecast: 'false' as unknown as boolean,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.plannedEvent.update).not.toHaveBeenCalled();
  });

  it('не удаляет чужое событие', async () => {
    prisma.plannedEvent.findFirst.mockResolvedValue(null);

    await expect(service.remove('event-1', 'user-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.plannedEvent.delete).not.toHaveBeenCalled();
  });

  it('удаляет включённое событие, оставляя его планы', async () => {
    prisma.plannedEvent.findFirst.mockResolvedValue({
      id: 'event-1',
      include_in_forecast: true,
    });

    await service.remove('event-1', 'user-1');

    expect(prisma.plannedEvent.delete).toHaveBeenCalledWith({
      where: { id: 'event-1', user_id: 'user-1', include_in_forecast: true },
    });
    expect(prisma.plannedExpense.deleteMany).not.toHaveBeenCalled();
  });

  it('блокирует выключенное событие и удаляет его планы и само событие одной транзакцией', async () => {
    prisma.plannedEvent.findFirst.mockResolvedValue({
      id: 'event-1',
      include_in_forecast: false,
    });
    const lock = Promise.resolve([{ id: 'event-1' }]);
    const deletePlans = Promise.resolve({ count: 2 });
    const deleteEvent = Promise.resolve({ id: 'event-1' });
    prisma.$queryRaw.mockReturnValue(lock);
    prisma.plannedExpense.deleteMany.mockReturnValue(deletePlans);
    prisma.plannedEvent.delete.mockReturnValue(deleteEvent);

    await service.remove('event-1', 'user-1', true);

    expect(prisma.$queryRaw).toHaveBeenCalledWith(
      expect.arrayContaining([expect.stringContaining('FOR UPDATE')]),
      'event-1',
      'user-1',
    );
    expect(prisma.plannedExpense.deleteMany).toHaveBeenCalledWith({
      where: { event_id: 'event-1', user_id: 'user-1' },
    });
    expect(prisma.plannedEvent.delete).toHaveBeenCalledWith({
      where: { id: 'event-1', user_id: 'user-1', include_in_forecast: false },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith([
      lock,
      deletePlans,
      deleteEvent,
    ]);
  });

  it.each([false, true])(
    'отклоняет удаление с подтверждением для другого состояния (include_in_forecast = %s)',
    async (includeInForecast) => {
      prisma.plannedEvent.findFirst.mockResolvedValue({
        id: 'event-1',
        include_in_forecast: includeInForecast,
      });

      await expect(
        service.remove('event-1', 'user-1', includeInForecast),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.plannedEvent.delete).not.toHaveBeenCalled();
      expect(prisma.plannedExpense.deleteMany).not.toHaveBeenCalled();
    },
  );
});

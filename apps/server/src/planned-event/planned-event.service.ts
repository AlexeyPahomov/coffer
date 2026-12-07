import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePlannedEventDto } from './dto/create-planned-event.dto';
import { UpdatePlannedEventDto } from './dto/update-planned-event.dto';

@Injectable()
export class PlannedEventService {
  constructor(private readonly prisma: PrismaService) {}

  private resolveTitle(title: string | undefined): string {
    const trimmed = title?.trim();
    if (!trimmed) {
      throw new BadRequestException('title is required');
    }
    return trimmed;
  }

  async assertOwned(id: string, userId: string) {
    const row = await this.prisma.plannedEvent.findFirst({
      where: { id, user_id: userId },
    });
    if (!row) {
      throw new NotFoundException('Planned event not found');
    }
    return row;
  }

  async create(userId: string, dto: CreatePlannedEventDto) {
    return this.prisma.plannedEvent.create({
      data: {
        user_id: userId,
        title: this.resolveTitle(dto.title),
        icon_name: dto.icon_name?.trim() || 'gift',
        icon_color: dto.icon_color?.trim() || 'purple',
      },
    });
  }

  findAll(userId: string) {
    return this.prisma.plannedEvent.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'asc' },
    });
  }

  async update(id: string, userId: string, dto: UpdatePlannedEventDto) {
    await this.assertOwned(id, userId);

    if (
      dto.include_in_forecast !== undefined &&
      typeof dto.include_in_forecast !== 'boolean'
    ) {
      throw new BadRequestException('include_in_forecast must be a boolean');
    }

    return this.prisma.plannedEvent.update({
      where: { id },
      data: {
        title:
          dto.title === undefined ? undefined : this.resolveTitle(dto.title),
        icon_name: dto.icon_name?.trim() || undefined,
        icon_color: dto.icon_color?.trim() || undefined,
        include_in_forecast: dto.include_in_forecast,
      },
    });
  }

  async remove(id: string, userId: string, deletePlans = false): Promise<void> {
    const event = await this.assertOwned(id, userId);
    const changedMessage =
      'Состояние события изменилось. Закройте окно и подтвердите удаление заново.';
    if (deletePlans !== !event.include_in_forecast) {
      throw new ConflictException(changedMessage);
    }

    const where = {
      id,
      user_id: userId,
      include_in_forecast: !deletePlans,
    };

    try {
      if (deletePlans) {
        await this.prisma.$transaction([
          // Блокировка события не даёт привязать новый план между двумя удалениями.
          this.prisma.$queryRaw`
            SELECT "id" FROM "PlannedEvent"
            WHERE "id" = ${id}::uuid AND "user_id" = ${userId}
            FOR UPDATE
          `,
          this.prisma.plannedExpense.deleteMany({
            where: { event_id: id, user_id: userId },
          }),
          this.prisma.plannedEvent.delete({ where }),
        ]);
      } else {
        await this.prisma.plannedEvent.delete({ where });
      }
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new ConflictException(changedMessage);
      }
      throw error;
    }
  }
}

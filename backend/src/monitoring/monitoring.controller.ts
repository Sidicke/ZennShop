import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { ReportErrorDto } from './dto/report-error.dto';
import { MonitoringService } from './monitoring.service';

/**
 * Remontée des erreurs — côté navigateur.
 *
 * La route est publique : une erreur arrive précisément quand la session
 * est cassée ou l'utilisateur déconnecté. Elle est strictement bornée
 * (throttle, longueurs maximales) et ne retourne aucun détail de la
 * plateforme.
 */
@ApiTags('monitoring')
@Controller('monitoring')
export class MonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}

  @Public()
  @Post('errors')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Signale une erreur côté navigateur' })
  async report(@Body() dto: ReportErrorDto) {
    // Contexte plat et borné : uniquement des scalaires, aucune structure
    // imbriquée — un rapport d'erreur ne doit pas pouvoir transporter de
    // donnée arbitraire en base.
    const context: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(dto.context ?? {}).slice(0, 12)) {
      if (typeof value === 'string') context[key] = value.slice(0, 300);
      else if (typeof value === 'number' || typeof value === 'boolean') context[key] = value;
    }

    await this.monitoring.recordError({
      kind: dto.kind,
      source: dto.source,
      message: dto.message,
      stack: dto.stack ?? null,
      context: context as Prisma.InputJsonValue,
    });
    return { recorded: true };
  }
}

/**
 * Supervision — côté administration de la plateforme.
 *
 * Ces endpoints ne sont pas des métadonnées : ils répondent à « la
 * plateforme va-t-elle bien ? » et « qu'est-ce qui bloque ? ».
 */
@ApiTags('monitoring')
@ApiBearerAuth()
@Roles('ADMIN')
@UseGuards(RolesGuard)
@Controller('admin/monitoring')
export class AdminMonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}

  @Get('errors')
  @ApiOperation({ summary: 'Erreurs signalées (filtres : origine, traitement, période)' })
  listErrors(
    @Query('kind') kind?: string,
    @Query('resolved') resolved?: 'pending' | 'resolved' | 'all',
    @Query('hours') hours?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.monitoring.listErrors({
      kind,
      resolved,
      hours: hours ? Number(hours) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('summary')
  @ApiOperation({ summary: 'État de la plateforme : erreurs, workers, files d’attente, base' })
  summary() {
    return this.monitoring.summary();
  }

  @Post('errors/:id/resolve')
  @ApiOperation({ summary: 'Marque une erreur comme traitée' })
  resolve(@Param('id') id: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.monitoring.resolveError(id, user?.email ?? 'équipe');
  }
}

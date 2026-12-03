import {
  Controller,
  Get,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProcessStatus } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { TrackingService } from './tracking.service';

/**
 * Suivi des traitements — côté administration de la plateforme.
 *
 * Ces endpoints n'affichent pas des métadonnées : ils répondent à des
 * questions d'exploitation. « Qu'est-ce qui a échoué ? », « Depuis quand ? »,
 * « Pour quelle boutique ? », « Quelle erreur ? ».
 */
@ApiTags('tracking')
@ApiBearerAuth()
@Roles('ADMIN')
@UseGuards(RolesGuard)
@Controller('admin/tracking')
export class TrackingController {
  constructor(private readonly tracking: TrackingService) {}

  @Get('events')
  @ApiOperation({
    summary: 'Journal des traitements (filtres : flux, statut, boutique, cible)',
  })
  listEvents(
    @Query('kind') kind?: string,
    @Query('status') status?: ProcessStatus,
    @Query('boutiqueId') boutiqueId?: string,
    @Query('targetType') targetType?: string,
    @Query('hours') hours?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const window = hours ? Math.min(720, Math.max(1, Number(hours) || 24)) : 24;
    return this.tracking.listEvents({
      kind,
      status,
      boutiqueId,
      targetType,
      since: new Date(Date.now() - window * 3600 * 1000),
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 25,
    });
  }

  @Get('summary')
  @ApiOperation({ summary: 'Synthèse du suivi : volume, taux d’échec, durées, flux en erreur' })
  summary(@Query('hours', new ParseIntPipe({ optional: true })) hours?: number) {
    return this.tracking.summary(hours ?? 24);
  }
}

import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RecordTrafficDto } from './dto/record-traffic.dto';
import { TrafficService } from './traffic.service';

/**
 * Trafic mesuré.
 *
 * - `POST /traffic/event` : le beacon de la vitrine (public, sans compte) ;
 * - `GET /admin/traffic/*` : la lecture côté administration.
 */
@ApiTags('traffic')
@Controller()
export class TrafficController {
  constructor(private readonly traffic: TrafficService) {}

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Post('traffic/event')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Enregistre une visite sur la vitrine (beacon)',
    description:
      'Le client envoie son chemin, son identifiant de visiteur anonyme et sa session. Le serveur rattache la visite à sa boutique, son produit ou son univers.',
  })
  async record(
    @Body() dto: RecordTrafficDto,
    @CurrentUser('id') userId?: string,
  ): Promise<void> {
    await this.traffic.record(dto, userId ?? null);
  }

  @ApiBearerAuth()
  @Roles('ADMIN')
  @UseGuards(RolesGuard)
  @Get('admin/traffic/summary')
  @ApiOperation({
    summary: 'Trafic mesuré : visiteurs, sessions, pages vues, conversion vers acheteurs',
  })
  summary(@Query('days') days?: string) {
    return this.traffic.summary(days ? Number(days) : 30);
  }

  @ApiBearerAuth()
  @Roles('ADMIN')
  @UseGuards(RolesGuard)
  @Get('admin/traffic/boutique/:boutiqueId')
  @ApiOperation({ summary: 'Trafic mesuré d’une boutique (pages vues, visiteurs, conversion)' })
  boutique(@Param('boutiqueId') boutiqueId: string, @Query('days') days?: string) {
    return this.traffic.boutiqueSummary(boutiqueId, days ? Number(days) : 30);
  }
}

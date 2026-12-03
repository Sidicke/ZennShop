import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { CreateReportDto } from './dto/create-report.dto';
import { ModerationService } from './moderation.service';

/**
 * Signalements — ce que les visiteurs et les clients remontent.
 *
 * La route accepte aussi les visiteurs sans compte : c'est le cas principal
 * (un produit frauduleux est vu par quelqu'un qui n'a pas de session). Elle
 * est donc strictement bornée : quelques signalements par heure et par IP.
 */
@ApiTags('moderation')
@Controller('moderation')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Public()
  @Post('reports')
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Signale un produit, une boutique ou un utilisateur' })
  create(@Body() dto: CreateReportDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.moderation.create(dto, user?.id ?? null);
  }
}

import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { RecordLegalAcceptancesDto } from './dto/record-acceptance.dto';
import { LegalService } from './legal.service';

@ApiTags('legal')
@Controller('legal')
export class LegalController {
  constructor(private readonly legalService: LegalService) {}

  @Public()
  @Get('documents')
  @ApiOperation({ summary: 'Catalogue public des documents juridiques versionnés' })
  listDocuments() {
    return this.legalService.getCatalog();
  }

  @Public()
  @Get('documents/:slug')
  @ApiOperation({ summary: 'Métadonnées d’un document juridique public' })
  getDocument(@Param('slug') slug: string) {
    return this.legalService.getDocumentMeta(slug);
  }

  @Post('accept')
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enregistrer une ou plusieurs acceptations juridiques versionnées' })
  accept(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RecordLegalAcceptancesDto,
    @Req() req: Request,
  ) {
    return this.legalService.recordAcceptances({
      userId: user.id,
      orderId: dto.orderId,
      boutiqueId: dto.boutiqueId,
      context: dto.context,
      documents: dto.documents,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get('my-acceptances')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consulter l’historique des conditions juridiques acceptées' })
  myAcceptances(@CurrentUser() user: AuthenticatedUser) {
    return this.legalService.getUserAcceptances(user.id);
  }
}

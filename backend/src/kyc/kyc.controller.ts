import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import {
  AdminKycDecisionDto,
  AttachKycDocumentDto,
  SubmitKycDossierDto,
  UpdateKycProfileDto,
} from './dto/kyc.dto';
import { KycService } from './kyc.service';
import { KycRetentionService } from './kyc-retention.service';

@Controller('kyc')
export class KycController {
  constructor(
    private readonly kyc: KycService,
    private readonly retention: KycRetentionService,
  ) {}

  @Get('boutiques/:boutiqueId')
  @Roles('VENDEUR', 'ADMIN')
  getSellerDossier(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
  ) {
    return this.kyc.getSellerDossier(user, boutiqueId);
  }

  @Patch('boutiques/:boutiqueId/profile')
  @Roles('VENDEUR', 'ADMIN')
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Body() dto: UpdateKycProfileDto,
  ) {
    return this.kyc.updateProfile(user, boutiqueId, dto);
  }

  @Post('boutiques/:boutiqueId/documents')
  @Roles('VENDEUR', 'ADMIN')
  attachDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Body() dto: AttachKycDocumentDto,
  ) {
    return this.kyc.attachDocument(user, boutiqueId, dto);
  }

  @Delete('boutiques/:boutiqueId/documents/:docId')
  @Roles('VENDEUR', 'ADMIN')
  deleteDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Param('docId') docId: string,
  ) {
    return this.kyc.deleteDocument(user, boutiqueId, docId);
  }

  @Post('boutiques/:boutiqueId/submit')
  @Roles('VENDEUR', 'ADMIN')
  submitDossier(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Req() req: Request,
    @Body() dto?: SubmitKycDossierDto,
  ) {
    return this.kyc.submitDossier(user, boutiqueId, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get('boutiques/:boutiqueId/documents/:docId/read-url')
  @Roles('VENDEUR', 'ADMIN')
  getDocumentReadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Param('docId') docId: string,
  ) {
    return this.kyc.getDocumentReadUrl(user, boutiqueId, docId);
  }

  @Post('admin/boutiques/:boutiqueId/start-review')
  @Roles('ADMIN')
  startReview(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
  ) {
    return this.kyc.startAdminReview(admin, boutiqueId);
  }

  @Patch('admin/boutiques/:boutiqueId/decision')
  @Roles('ADMIN')
  adminDecide(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Body() dto: AdminKycDecisionDto,
  ) {
    return this.kyc.adminDecide(admin, boutiqueId, dto);
  }

  @Get('admin/retention-policy')
  @Roles('ADMIN')
  getRetentionPolicy() {
    return this.retention.getPolicy();
  }

  @Patch('admin/retention-policy')
  @Roles('ADMIN')
  updateRetentionPolicy(
    @CurrentUser() admin: AuthenticatedUser,
    @Body()
    body: {
      approvedRetentionDays?: number;
      rejectedRetentionDays?: number;
      replacedRetentionDays?: number;
      abandonedRetentionDays?: number;
      autoDeletionEnabled?: boolean;
    },
  ) {
    return this.retention.updatePolicy(admin, body);
  }

  @Post('admin/retention-cleanup')
  @Roles('ADMIN')
  runRetentionCleanup(
    @Body() body?: { dryRun?: boolean; force?: boolean; limit?: number },
  ) {
    return this.retention.runCleanup({
      dryRun: body?.dryRun ?? true,
      force: body?.force ?? false,
      limit: body?.limit,
    });
  }

  @Patch('admin/objects/:objectId/legal-hold')
  @Roles('ADMIN')
  setLegalHold(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('objectId') objectId: string,
    @Body() body: { legalHold: boolean; reason?: string },
  ) {
    return this.retention.setLegalHold(admin, objectId, Boolean(body.legalHold), body.reason);
  }
}

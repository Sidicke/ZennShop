import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { CertificationService } from './certification.service';
import {
  AdminCertificationDecisionDto,
  AttachCertificationDocumentDto,
  UpdateCertificationRequestDto,
} from './dto/certification.dto';

@Controller('certification')
export class CertificationController {
  constructor(private readonly certification: CertificationService) {}

  @Get('boutiques/:boutiqueId')
  @Roles('VENDEUR', 'ADMIN')
  getSellerCertification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
  ) {
    return this.certification.getSellerCertification(user, boutiqueId);
  }

  @Patch('boutiques/:boutiqueId/summary')
  @Roles('VENDEUR', 'ADMIN')
  updateSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Body() dto: UpdateCertificationRequestDto,
  ) {
    return this.certification.updateSummary(user, boutiqueId, dto);
  }

  @Post('boutiques/:boutiqueId/documents')
  @Roles('VENDEUR', 'ADMIN')
  attachDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Body() dto: AttachCertificationDocumentDto,
  ) {
    return this.certification.attachDocument(user, boutiqueId, dto);
  }

  @Delete('boutiques/:boutiqueId/documents/:docId')
  @Roles('VENDEUR', 'ADMIN')
  deleteDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Param('docId') docId: string,
  ) {
    return this.certification.deleteDocument(user, boutiqueId, docId);
  }

  @Post('boutiques/:boutiqueId/submit')
  @Roles('VENDEUR', 'ADMIN')
  submitRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
  ) {
    return this.certification.submitRequest(user, boutiqueId);
  }

  @Get('boutiques/:boutiqueId/documents/:docId/read-url')
  @Roles('VENDEUR', 'ADMIN')
  getDocumentReadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Param('docId') docId: string,
  ) {
    return this.certification.getDocumentReadUrl(user, boutiqueId, docId);
  }

  @Get('admin/policy')
  @Roles('ADMIN')
  getPolicy() {
    return this.certification.getPolicy();
  }

  @Patch('admin/policy')
  @Roles('ADMIN')
  updatePolicy(
    @CurrentUser() admin: AuthenticatedUser,
    @Body()
    body: {
      revenueThresholdXof?: number;
      ordersThreshold?: number;
      gracePeriodDays?: number;
      mandatoryCategories?: string[];
      autoBlockEnabled?: boolean;
    },
  ) {
    return this.certification.updatePolicy(admin, body);
  }

  @Get('admin/dossiers')
  @Roles('ADMIN')
  adminList(@Query('status') status?: string) {
    return this.certification.adminList(status);
  }

  @Get('admin/boutiques/:boutiqueId')
  @Roles('ADMIN')
  adminDetail(@Param('boutiqueId') boutiqueId: string) {
    return this.certification.adminDetail(boutiqueId);
  }

  @Patch('admin/boutiques/:boutiqueId/decision')
  @Roles('ADMIN')
  adminDecide(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('boutiqueId') boutiqueId: string,
    @Body() dto: AdminCertificationDecisionDto,
  ) {
    return this.certification.adminDecide(admin, boutiqueId, dto);
  }
}

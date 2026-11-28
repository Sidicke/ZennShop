import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Query, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { ReceiptsService } from './receipts.service';

class GuestReceiptRequestDto {
  @IsString() @MinLength(3) @MaxLength(64)
  orderReference: string;

  @IsEmail() @MaxLength(160)
  email: string;
}

@Controller('receipts')
export class ReceiptsController {
  constructor(private readonly receipts: ReceiptsService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 300000 } })
  @HttpCode(HttpStatus.OK)
  @Post('guest/request')
  requestGuestReceipt(@Body() dto: GuestReceiptRequestDto) {
    return this.receipts.requestGuestReceiptLink(dto.orderReference, dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Get('guest/:token/pdf')
  async downloadGuest(@Param('token') token: string, @Res() response: Response) {
    const receipt = await this.receipts.downloadByGuestToken(token);
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${receipt.receiptNumber}.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.send(Buffer.from(receipt.pdf));
  }

  @Get('admin/search')
  @Roles('ADMIN')
  search(@Query('q') query?: string) {
    return this.receipts.search(query ?? '');
  }

  @Get('admin/vouchers/search')
  @Roles('ADMIN')
  searchVouchers(@Query('q') query?: string) {
    return this.receipts.searchVouchers(query ?? '');
  }

  /* ===== Reçus de paiement de commande ===== */

  @Post('orders/:orderId')
  issue(@Param('orderId') orderId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.receipts.issue(orderId, user);
  }

  @Get('orders/:orderId/pdf')
  async download(@Param('orderId') orderId: string, @CurrentUser() user: AuthenticatedUser, @Res() response: Response) {
    const receipt = await this.receipts.download(orderId, user);
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${receipt.receiptNumber}.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.send(Buffer.from(receipt.pdf));
  }

  /* ===== Justificatifs de retrait vendeur ===== */

  @Post('withdrawals/:withdrawalId')
  @Roles('VENDEUR', 'ADMIN')
  issueWithdrawal(@Param('withdrawalId') withdrawalId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.receipts.issueWithdrawalVoucher(withdrawalId, user);
  }

  @Get('withdrawals/:withdrawalId/pdf')
  @Roles('VENDEUR', 'ADMIN')
  async downloadWithdrawal(
    @Param('withdrawalId') withdrawalId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    const voucher = await this.receipts.downloadWithdrawalVoucher(withdrawalId, user);
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${voucher.receiptNumber}.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.send(Buffer.from(voucher.pdf));
  }

  /* ===== Justificatifs de remboursement effectué ===== */

  @Post('refunds/:refundId')
  @Roles('CLIENT', 'VENDEUR', 'ADMIN')
  issueRefund(@Param('refundId') refundId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.receipts.issueRefundVoucher(refundId, user);
  }

  @Get('refunds/:refundId/pdf')
  @Roles('CLIENT', 'VENDEUR', 'ADMIN')
  async downloadRefund(
    @Param('refundId') refundId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    const voucher = await this.receipts.downloadRefundVoucher(refundId, user);
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${voucher.receiptNumber}.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.send(Buffer.from(voucher.pdf));
  }

  /* ===== Vérification publique (QR Code) ===== */

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @Get('verify/:token')
  verify(@Param('token') token: string) {
    return this.receipts.verify(token);
  }
}

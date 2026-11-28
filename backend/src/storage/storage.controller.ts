import { Body, Controller, Delete, Get, Header, Param, Post, Put, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { ConfirmUploadDto, RequestUploadDto } from './dto/storage.dto';
import { StorageService } from './storage.service';

@Controller('storage')
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('upload-url')
  requestUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestUploadDto,
  ) {
    return this.storage.requestUpload(user, dto);
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('confirm')
  confirmUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConfirmUploadDto,
  ) {
    return this.storage.confirmUpload(user, dto);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Put('local-upload/:token')
  async localUpload(
    @Param('token') token: string,
    @Req() req: Request,
  ) {
    const contentType = String(req.headers['content-type'] || '').split(';')[0].trim();
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    return this.storage.handleLocalUpload(token, contentType, body);
  }

  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Get('local-read/:token')
  @Header('X-Content-Type-Options', 'nosniff')
  async localRead(
    @Param('token') token: string,
    @Res() res: Response,
  ) {
    const file = await this.storage.handleLocalRead(token);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(file.buffer);
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('objects/:id/read-url')
  getPrivateReadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.storage.getPrivateReadUrl(user, id);
  }

  @Delete('objects/:id')
  deleteObject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.storage.deleteObject(user, id);
  }
}

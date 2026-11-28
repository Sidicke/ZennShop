import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { ReceiptsController } from './receipts.controller';
import { ReceiptsService } from './receipts.service';

@Module({ imports: [MailModule], controllers: [ReceiptsController], providers: [ReceiptsService] })
export class ReceiptsModule {}

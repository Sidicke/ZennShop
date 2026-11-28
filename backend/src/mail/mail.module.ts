import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { EmailOutboxService } from './email-outbox.service';
import { EmailOutboxWorker } from './email-outbox.worker';

/**
 * Module e-mail transactionnel global (Outbox PostgreSQL + SMTP Nodemailer / Resend).
 */
@Global()
@Module({
  providers: [MailService, EmailOutboxService, EmailOutboxWorker],
  exports: [MailService, EmailOutboxService, EmailOutboxWorker],
})
export class MailModule {}

import { Module } from '@nestjs/common';
import { KycController } from './kyc.controller';
import { KycService } from './kyc.service';
import { KycRetentionService } from './kyc-retention.service';
import { KycRetentionWorker } from './kyc-retention.worker';

@Module({
  controllers: [KycController],
  providers: [KycService, KycRetentionService, KycRetentionWorker],
  exports: [KycService, KycRetentionService],
})
export class KycModule {}

import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { DeliveryController } from './delivery.controller';
import { DeliveryService } from './delivery.service';
import { SettlementWorker } from './settlement.worker';

@Module({
  imports: [PrismaModule],
  controllers: [DeliveryController],
  providers: [DeliveryService, SettlementWorker],
  exports: [DeliveryService],
})
export class DeliveryModule {}

import { Global, Module } from '@nestjs/common';
import { TrackingController } from './tracking.controller';
import { TrackingService } from './tracking.service';

/**
 * Le suivi des traitements est global : tous les modules métier (commandes,
 * produits, messagerie, envois) peuvent tracer leurs flux sans réimporter
 * le module à chaque fois.
 */
@Global()
@Module({
  controllers: [TrackingController],
  providers: [TrackingService],
  exports: [TrackingService],
})
export class TrackingModule {}

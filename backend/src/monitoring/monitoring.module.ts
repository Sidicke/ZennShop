import { Global, Module } from '@nestjs/common';
import { AdminMonitoringController, MonitoringController } from './monitoring.controller';
import { MonitoringService } from './monitoring.service';

/**
 * La supervision est globale : le filtre global d'exceptions (pour les
 * erreurs serveur) et les workers (pour leurs battements de cœur) doivent
 * pouvoir l'utiliser sans réimporter le module partout.
 */
@Global()
@Module({
  controllers: [MonitoringController, AdminMonitoringController],
  providers: [MonitoringService],
  exports: [MonitoringService],
})
export class MonitoringModule {}

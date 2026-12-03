import { Global, Module } from '@nestjs/common';
import { TrafficController } from './traffic.controller';
import { TrafficService } from './traffic.service';

/**
 * Le trafic mesuré est global : la vitrine (beacon), les commandes (session
 * qui convertit) et l'administration (lecture) partagent le même service.
 */
@Global()
@Module({
  controllers: [TrafficController],
  providers: [TrafficService],
  exports: [TrafficService],
})
export class TrafficModule {}

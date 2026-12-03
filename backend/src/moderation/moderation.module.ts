import { Module } from '@nestjs/common';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';

/**
 * Signalements de contenu — la file de travail de la modération.
 *
 * Le service est global : le contrôleur public et l'écran d'administration
 * s'en servent sans réimporter le module.
 */
@Module({
  controllers: [ModerationController],
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}

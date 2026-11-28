import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { requireJwtSecret } from './config/jwt-secret.util';
import { WsAuthGuard } from './guards/ws-auth.guard';
import { IdempotencyService } from './services/idempotency.service';
import { SellerEligibilityService } from './services/seller-eligibility.service';

/**
 * CommonModule — partagé globalement.
 * Fournit WsAuthGuard, IdempotencyService et SellerEligibilityService pour toute l'application.
 */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: requireJwtSecret(config, 'JWT_ACCESS_SECRET'),
      }),
    }),
  ],
  providers: [WsAuthGuard, IdempotencyService, SellerEligibilityService],
  exports: [WsAuthGuard, JwtModule, IdempotencyService, SellerEligibilityService],
})
export class CommonModule {}


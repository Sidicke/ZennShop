import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import { StorageController } from './storage.controller';
import { StorageService } from './storage.service';
import { STORAGE_PROVIDER_TOKEN } from './storage-provider.interface';
import { R2StorageProvider } from './providers/r2-storage.provider';
import { MockStorageProvider } from './providers/mock-storage.provider';
import { LocalStorageProvider } from './providers/local-storage.provider';

@Global()
@Module({
  controllers: [StorageController],
  providers: [
    {
      provide: STORAGE_PROVIDER_TOKEN,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const logger = new Logger('StorageModule');
        const nodeEnv = (config.get<string>('NODE_ENV')?.trim().toLowerCase() || 'development');
        const mode = (config.get<string>('STORAGE_PROVIDER')?.trim().toLowerCase() || (nodeEnv === 'test' ? 'mock' : 'local'));
        const accountId = config.get<string>('R2_ACCOUNT_ID')?.trim();
        const accessKeyId = config.get<string>('R2_ACCESS_KEY_ID')?.trim();
        const secretAccessKey = config.get<string>('R2_SECRET_ACCESS_KEY')?.trim();

        const hasR2Creds = Boolean(
          accountId &&
          accessKeyId &&
          secretAccessKey &&
          !secretAccessKey.includes('YOUR_'),
        );

        if (nodeEnv === 'production') {
          if (mode !== 'r2' || !hasR2Creds) {
            throw new Error(
              '[storage] SÉCURITÉ : En production, STORAGE_PROVIDER=r2 avec des credentials valides est obligatoire. Le stockage local/mock est interdit.',
            );
          }
          logger.log('[storage] Fournisseur Cloudflare R2 actif (production).');
          return new R2StorageProvider({
            accountId: accountId!,
            accessKeyId: accessKeyId!,
            secretAccessKey: secretAccessKey!,
          });
        }

        if (mode === 'r2' && hasR2Creds) {
          logger.log('[storage] Fournisseur Cloudflare R2 actif.');
          return new R2StorageProvider({
            accountId: accountId!,
            accessKeyId: accessKeyId!,
            secretAccessKey: secretAccessKey!,
          });
        }

        if (mode === 'mock' && nodeEnv === 'test') {
          logger.log('[storage] MockStorageProvider actif (tests automatisés).');
          return new MockStorageProvider();
        }

        if (mode === 'r2') {
          logger.warn('[storage] STORAGE_PROVIDER=r2 mais credentials incomplets — bascule sur LocalStorageProvider (développement).');
        } else {
          logger.log('[storage] LocalStorageProvider actif (stockage privé local sur disque).');
        }

        const rootDir = config.get<string>('STORAGE_LOCAL_DIR')?.trim() || path.resolve(process.cwd(), '.local-storage');
        const port = config.get<string>('PORT')?.trim() || '3000';
        const apiBaseUrl = config.get<string>('API_PUBLIC_URL')?.trim() || `http://localhost:${port}`;
        const signingSecret =
          config.get<string>('STORAGE_LOCAL_SIGNING_SECRET')?.trim() ||
          config.get<string>('JWT_ACCESS_SECRET')?.trim() ||
          'dev-local-storage-signing-secret';

        return new LocalStorageProvider({
          rootDir,
          apiBaseUrl,
          signingSecret,
          nodeEnv,
        });
      },
    },
    StorageService,
  ],
  exports: [StorageService, STORAGE_PROVIDER_TOKEN],
})
export class StorageModule {}

import type { ConfigService } from '@nestjs/config';

export type JwtSecretKey = 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET';

/**
 * Centralise la récupération des secrets JWT et interdit tout secret de secours
 * codé en dur hors environnement de test (`NODE_ENV=test`).
 */
export function requireJwtSecret(config: ConfigService, key: JwtSecretKey): string {
  const value = config.get<string>(key)?.trim();
  if (value) return value;

  const nodeEnv = (config.get<string>('NODE_ENV') ?? process.env.NODE_ENV ?? '').trim().toLowerCase();
  if (nodeEnv === 'test') {
    return `jest-isolated-${key.toLowerCase()}-secret`;
  }

  throw new Error(`[Security] ${key} est obligatoire et doit être configuré dans l'environnement.`);
}

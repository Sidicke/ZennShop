import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { json, raw, urlencoded } from 'express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { InputSanitizationPipe } from './common/pipes/input-sanitization.pipe';
import { MonitoringService } from './monitoring/monitoring.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  // Limite des payloads JSON : 1 Mo est largement suffisant (commandes,
  // catalogue, messagerie). Une limite élevée (ex. 25 Mo) élargit la surface
  // d'attaque DoS applicatif pour aucun besoin métier réel.
  app.use(
    '/api/v1/storage/local-upload',
    raw({
      type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      limit: '12mb',
    }),
  );
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ limit: '1mb', extended: true }));
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  const nodeEnv = config.get<string>('NODE_ENV') ?? 'development';
  const isProd = nodeEnv === 'production';

  // ── Vérifications de sécurité critiques au démarrage ──────────────────────

  // 0. Avertissements de configuration risquée (sinon fail-open silencieux)
  if (isProd && config.get<string>('COOKIE_SECURE') !== 'true') {
    logger.warn(
      'COOKIE_SECURE != "true" en production : le cookie de refresh ne sera ' +
        'PAS marqué Secure (transmissible en HTTP clair). À corriger dès que le domaine est servi en HTTPS.',
    );
  }
  const corsOriginsCheck = config.get<string>('CORS_ORIGINS');
  if (isProd && (!corsOriginsCheck || corsOriginsCheck.includes('localhost'))) {
    logger.warn(
      'CORS_ORIGINS absent ou contient "localhost" en production : vérifiez la liste blanche des origines autorisées.',
    );
  }

  // 1. Secrets JWT forts obligatoires en production
  const jwtAccessSecret = config.get<string>('JWT_ACCESS_SECRET');
  const jwtRefreshSecret = config.get<string>('JWT_REFRESH_SECRET');
  if (
    isProd &&
    (!jwtAccessSecret ||
      jwtAccessSecret === 'dev-access-secret' ||
      jwtAccessSecret === 'change-me-access-secret' ||
      !jwtRefreshSecret ||
      jwtRefreshSecret === 'dev-refresh-secret' ||
      jwtRefreshSecret === 'change-me-refresh-secret')
  ) {
    logger.error(
      'ERREUR DE SÉCURITÉ CRITIQUE : JWT_ACCESS_SECRET et JWT_REFRESH_SECRET doivent être configurés avec des clés fortes en production !',
    );
    process.exit(1);
  }

  // 1bis. Avertissement secrets JWT trop courts (< 32 caractères)
  const SECRET_MIN_LENGTH = 32;
  for (const [name, value] of [
    ['JWT_ACCESS_SECRET', jwtAccessSecret],
    ['JWT_REFRESH_SECRET', jwtRefreshSecret],
  ] as const) {
    if (value && value.length < SECRET_MIN_LENGTH) {
      logger.warn(
        `${name} fait moins de ${SECRET_MIN_LENGTH} caractères : un secret court réduit la résistance au bruteforce hors ligne. Utilisez openssl rand -hex 32.`,
      );
    }
  }

  // 2. Clé de chiffrement de la messagerie obligatoire
  const messagingKey = config.get<string>('MESSAGING_ENCRYPTION_KEY');
  if (!messagingKey) {
    logger.error(
      'ERREUR DE SÉCURITÉ CRITIQUE : MESSAGING_ENCRYPTION_KEY est absente. ' +
        'Générez une clé aléatoire (ex: openssl rand -hex 32) et ajoutez-la dans .env.',
    );
    process.exit(1);
  }

  // 3. Stockage : en production, les médias (photos produits, pièces KYC) ne
  //    peuvent pas vivre sur le disque du conteneur : ils y seraient perdus
  //    à chaque redéploiement, et les URL servies seraient inaccessibles.
  //    Le stockage local est un mode de développement, pas un mode de
  //    production : on refuse de démarrer plutôt que d'accepter une perte.
  const storageProvider = config.get<string>('STORAGE_PROVIDER')?.trim().toLowerCase() || 'local';
  if (isProd && storageProvider !== 'r2') {
    logger.error(
      `ERREUR DE CONFIGURATION CRITIQUE : STORAGE_PROVIDER=${storageProvider} en production. ` +
        'Les médias doivent être stockés dans Cloudflare R2 (STORAGE_PROVIDER=r2). ' +
        'Les fichiers écrits sur le disque du serveur seraient perdus à chaque redéploiement.',
    );
    process.exit(1);
  }

  // ── Sécurité HTTP ─────────────────────────────────────────────────────────

  // Trust proxy : nécessaire pour que ThrottlerGuard récupère la vraie IP cliente
  // lorsque l'API est derrière Nginx, Cloudflare ou un load-balancer AWS.
  // ⚠️ Conditionnel : activé SEULEMENT en production derrière un reverse proxy.
  // En dev (ou sans proxy), le laisser actif permet le spoof d'IP via
  // X-Forwarded-For et donc le contournement du rate limiting par IP.
  if (isProd) {
    const expressApp = app.getHttpAdapter().getInstance() as { set: (key: string, val: unknown) => void };
    expressApp.set('trust proxy', 1);
  }

  // Helmet : sécurité HTTP renforcée avec Content Security Policy personnalisée.
  // La CSP autorise uniquement les scripts/styles/images de la même origine
  // et du frontend Next.js — bloque les injections XSS cross-origin.
  const rawOriginsForCsp = config.get<string>('CORS_ORIGINS') ?? 'http://localhost:3001';
  const frontendOrigins = rawOriginsForCsp
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"], // unsafe-inline pour les styles inline NestJS (Swagger dev)
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'", ...frontendOrigins],
          fontSrc: ["'self'", 'https:', 'data:'],
          objectSrc: ["'none'"],
          mediaSrc: ["'self'"],
          frameSrc: ["'none'"],
          upgradeInsecureRequests: isProd ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false, // désactivé pour compatibilité Socket.IO
    }),
  );

  const rawOrigins = rawOriginsForCsp;
  const origins = rawOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  /**
   * En développement, le frontend est aussi servi sur l'adresse réseau
   * (`http://192.168.x.x:3001`). Sans cette autorisation, le navigateur
   * bloque la réponse (CORS) et l'écran affiche « serveur injoignable » alors
   * que l'API répond parfaitement.
   */
  const isAllowedOrigin = (origin: string | undefined): boolean => {
    if (!origin) return true; // requêtes sans Origin (curl, mobile natif)
    if (origins.includes(origin)) return true;
    if (!isProd) {
      try {
        const url = new URL(origin);
        const host = url.hostname;
        const isPrivateHost =
          host === 'localhost' ||
          host === '127.0.0.1' ||
          host === '::1' ||
          host === '[::1]' ||
          /^10\.\d+\.\d+\.\d+$/.test(host) ||
          /^192\.168\.\d+\.\d+$/.test(host) ||
          /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host);
        return url.protocol === 'http:' && isPrivateHost && url.port === '3001';
      } catch {
        return false;
      }
    }
    return false;
  };

  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (isAllowedOrigin(origin)) {
        callback(null, true);
      } else {
        // Pas d'en-tête CORS : le navigateur bloque la réponse (comportement
        // standard). Une erreur HTTP ici exposerait des informations.
        callback(null, false);
      }
    },
    credentials: true, // nécessaire pour le cookie httpOnly (refresh token)
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  });

  // Cookie parser pour lire le refresh token httpOnly
  app.use(cookieParser());


  // Validation stricte : sanitisation des octets nuls + rejet des champs inconnus
  app.useGlobalPipes(
    new InputSanitizationPipe(),
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Filtre global d'exceptions : assainissement des réponses d'erreur (anti fuite d'info)
  // et enregistrement des incidents 5xx pour la supervision.
  app.useGlobalFilters(new AllExceptionsFilter(config, app.get(MonitoringService)));

  // Préfixe global : /api/v1/...
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();

  const port = Number(config.get<string>('PORT') ?? 3000);

  // Swagger (documentation API — désactivé en production pour la sécurité)
  if (!isProd) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Plateforme e-commerce multi-vendeur — API')
      .setDescription(
        'API NestJS : authentification JWT + refresh (cookie httpOnly), boutiques multi-vendeur, messagerie temps réel (WebSocket), catalogue et commandes.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
    logger.log(`Documentation Swagger : http://localhost:${port}/api/docs`);
  }

  await app.listen(port);
  logger.log(`API démarrée en mode ${nodeEnv} sur http://localhost:${port}/api/v1`);
}
void bootstrap();

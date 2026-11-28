import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';

/**
 * Global Exception Filter — Anti Information Leakage (CWE-209).
 * Capture toutes les exceptions de l'application pour empêcher toute fuite
 * d'informations sensibles (traces de pile, erreurs SQL/Prisma, schéma DB).
 */
const HTTP_ERROR_LABELS: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Payload Too Large',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly config: ConfigService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isProd = this.config.get<string>('NODE_ENV') === 'production';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Une erreur interne est survenue. Veuillez réessayer ultérieurement.';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      error = HTTP_ERROR_LABELS[status] ?? 'Error';
      const res = exception.getResponse();
      if (typeof res === 'object' && res !== null) {
        const resObj = res as Record<string, any>;
        message = resObj.message ?? exception.message;
        if (typeof resObj.error === 'string' && resObj.error.length > 0) {
          error = resObj.error;
        }
      } else {
        message = String(res);
      }
    } else {
      const err = exception as {
        name?: string;
        type?: string;
        code?: string;
        message?: string;
        stack?: string;
        meta?: { driverAdapterError?: { cause?: { code?: string } } };
      };
      const pgCode = err?.meta?.driverAdapterError?.cause?.code;

      if (err?.type === 'entity.too.large' || err?.name === 'PayloadTooLargeError') {
        status = HttpStatus.PAYLOAD_TOO_LARGE;
        error = 'Payload Too Large';
        message = 'Le corps de la requête dépasse la taille maximale autorisée.';
      } else if (exception instanceof SyntaxError && err?.type === 'entity.parse.failed') {
        status = HttpStatus.BAD_REQUEST;
        error = 'Bad Request';
        message = 'Corps JSON invalide.';
      } else if (err?.code === 'P2023' || pgCode === '22021' || pgCode === '22P02' || err?.message?.includes('invalid byte sequence')) {
        // Erreurs de format/encodage d'entrée Prisma/PostgreSQL -> 400 Bad Request
        status = HttpStatus.BAD_REQUEST;
        error = 'Bad Request';
        message = 'Paramètre de requête invalide.';
      } else {
        // Erreur non gérée / Crash inattendu
        this.logger.error(
          `[500 Unhandled Error] ${request.method} ${request.url} - ${err?.message}`,
          err?.stack,
        );

        // En développement, on peut afficher l'erreur brute pour faciliter le debug
        if (!isProd) {
          message = err?.message || 'Internal server error';
        }
      }
    }

    response.status(status).json({
      statusCode: status,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}

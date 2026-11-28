import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { WsException } from '@nestjs/websockets';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface';
import { requireJwtSecret } from '../config/jwt-secret.util';
import { extractWsToken } from '../utils/ws-token.util';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * WsAuthGuard — authentifie la connexion WebSocket au handshake.
 * Le token est attendu dans handshake.auth.token (Socket.IO client) ou
 * handshake.headers.authorization.
 */
@Injectable()
export class WsAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const client = context.switchToWs().getClient<{
      handshake: Parameters<typeof extractWsToken>[0];
      data?: unknown;
    }>();
    const token = extractWsToken(client.handshake);

    if (!token) throw new WsException('Token manquant');

    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        email: string;
        role: string;
        tv?: number;
      }>(token, {
        secret: requireJwtSecret(this.config, 'JWT_ACCESS_SECRET'),
      });
      const dbUser = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, role: true, status: true },
      });
      if (!dbUser || dbUser.status === 'BLOCKED') {
        throw new WsException('Compte introuvable ou bloqué');
      }
      const revocation = await this.prisma.idempotencyKey.findUnique({
        where: { key: `auth-session-version:${dbUser.id}` },
      });
      const currentVersion = (revocation?.responseBody as { version?: number } | null)?.version;
      if (
        revocation &&
        revocation.expiresAt > new Date() &&
        typeof currentVersion === 'number' &&
        currentVersion > 0 &&
        payload.tv !== currentVersion
      ) {
        throw new WsException('Session révoquée');
      }
      const user: AuthenticatedUser = {
        id: dbUser.id,
        email: dbUser.email,
        role: dbUser.role as AuthenticatedUser['role'],
      };
      // Attache l'utilisateur au socket pour le gateway
      (client as unknown as { data: AuthenticatedUser }).data = user;
      return true;
    } catch (err) {
      if (err instanceof WsException) throw err;
      throw new WsException('Token invalide ou expiré');
    }
  }
}

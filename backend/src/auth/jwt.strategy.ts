import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
import { requireJwtSecret } from '../common/config/jwt-secret.util';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  iat?: number;
  tv?: number;
}

/** Valide l'access token (Authorization: Bearer) et construit req.user */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: requireJwtSecret(config, 'JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, status: true },
    });
    if (!user || user.status === 'BLOCKED') {
      throw new UnauthorizedException('Compte introuvable ou bloqué par la plateforme');
    }
    const revocation = await this.prisma.idempotencyKey.findUnique({
      where: { key: `auth-session-version:${user.id}` },
    });
    const currentVersion = (revocation?.responseBody as { version?: number } | null)?.version;
    if (
      revocation &&
      revocation.expiresAt > new Date() &&
      typeof currentVersion === 'number' &&
      currentVersion > 0 &&
      payload.tv !== currentVersion
    ) {
      throw new UnauthorizedException('Session révoquée, veuillez vous reconnecter');
    }
    return {
      id: user.id,
      email: user.email,
      role: user.role,
    };
  }
}

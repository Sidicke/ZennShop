import * as fs from 'fs';
import * as path from 'path';
import type { Transporter } from 'nodemailer';
import type { Resend } from 'resend';

export type MailProviderName = 'smtp' | 'resend' | 'dry-run';
export type MailMode = 'auto' | 'smtp' | 'resend' | 'dry-run';

export interface OutboxSendPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  from: string;
  replyTo?: string;
  channel: 'system' | 'activity';
}

export interface MailSendResult {
  provider: MailProviderName;
  messageId?: string;
}

/** Erreur permanente : aucune nouvelle tentative ne pourra réussir (destinataire invalide, 5xx SMTP définitif, 400/422 API). */
export class MailPermanentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MailPermanentError';
  }
}

const EMAIL_REGEX = /^[^\s@,;<>()[\]\\]+@[^\s@,;<>()[\]\\]+\.[^\s@,;<>()[\]\\]{2,}$/;

/** Valide et normalise une adresse destinataire tout en bloquant l'injection d'en-têtes CRLF. */
export function sanitizeRecipientEmail(raw: string): string {
  const cleaned = String(raw ?? '').trim();
  if (/[\r\n]/.test(cleaned) || !EMAIL_REGEX.test(cleaned)) {
    throw new MailPermanentError('Adresse e-mail destinataire invalide.');
  }
  return cleaned.toLowerCase();
}

/** Supprime tout retour chariot d'un en-tête texte (sujet, reply-to). */
export function sanitizeHeaderText(raw: string): string {
  return String(raw ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

/** Expurge toute clé API, mot de passe ou jeton avant journalisation ou stockage en base. */
export function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Erreur inconnue');
  return raw
    .replace(/\bre_[A-Za-z0-9_]{8,}\b/g, '[REDACTED_RESEND_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(password|pass|secret|token|apiKey)\s*[:=]\s*\S+/gi, '$1=[REDACTED]')
    .replace(/:\/\/[^:@/\s]+:[^@/\s]+@/g, '://[REDACTED]@')
    .slice(0, 500);
}

/** Résout le logo PNG inline depuis le backend autonome ou le monorepo frontend. */
export function resolveMailLogoPath(): string | null {
  const candidates = [
    path.resolve(__dirname, '../../assets/mail/zennshop-email-logo.png'),
    path.resolve(process.cwd(), 'assets/mail/zennshop-email-logo.png'),
    path.resolve(__dirname, '../../../frontend/public/logo/zennshop-email-logo.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export interface MailProvider {
  readonly name: MailProviderName;
  send(payload: OutboxSendPayload): Promise<MailSendResult>;
}

export class SmtpMailProvider implements MailProvider {
  readonly name = 'smtp' as const;

  constructor(
    private readonly getTransporter: (channel: 'system' | 'activity') => Transporter | null,
  ) {}

  async send(payload: OutboxSendPayload): Promise<MailSendResult> {
    const transporter = this.getTransporter(payload.channel);
    if (!transporter) {
      throw new Error('Transport SMTP indisponible pour ce canal.');
    }

    const to = sanitizeRecipientEmail(payload.to);
    const subject = sanitizeHeaderText(payload.subject);
    const replyTo = payload.replyTo ? sanitizeRecipientEmail(payload.replyTo) : undefined;
    const logoPath = resolveMailLogoPath();
    const html = logoPath
      ? payload.html
          .replace(
            /<!--ZS_LOGO_HEADER_START-->[\s\S]*?<!--ZS_LOGO_HEADER_END-->/g,
            '<img src="cid:zennshop-logo@zennshop.com" width="114" height="32" alt="ZennShop" style="display:block;width:114px;height:32px;border:0;outline:none;" />',
          )
          .replace(
            /<!--ZS_LOGO_SIGNATURE_START-->[\s\S]*?<!--ZS_LOGO_SIGNATURE_END-->/g,
            '<img src="cid:zennshop-logo@zennshop.com" width="78" height="22" alt="ZennShop" style="display:block;width:78px;height:22px;border:0;outline:none;" />',
          )
      : payload.html;

    try {
      const info = await transporter.sendMail({
        from: payload.from,
        to,
        subject,
        html,
        text: payload.text,
        replyTo,
        attachments: logoPath
          ? [
              {
                filename: 'zennshop-logo.png',
                path: logoPath,
                cid: 'zennshop-logo@zennshop.com',
                contentDisposition: 'inline',
              },
            ]
          : undefined,
      });
      return { provider: 'smtp', messageId: info?.messageId };
    } catch (err: any) {
      const responseCode = Number(err?.responseCode ?? 0);
      if (responseCode >= 500 && responseCode < 600 && responseCode !== 502 && responseCode !== 503 && responseCode !== 504) {
        throw new MailPermanentError(sanitizeErrorMessage(err));
      }
      throw new Error(sanitizeErrorMessage(err));
    }
  }
}

export class ResendMailProvider implements MailProvider {
  readonly name = 'resend' as const;

  constructor(private readonly resend: Resend) {}

  async send(payload: OutboxSendPayload): Promise<MailSendResult> {
    const to = sanitizeRecipientEmail(payload.to);
    const subject = sanitizeHeaderText(payload.subject);
    const replyTo = payload.replyTo ? sanitizeRecipientEmail(payload.replyTo) : undefined;

    const { data, error } = await this.resend.emails.send({
      from: payload.from,
      to,
      replyTo,
      subject,
      html: payload.html,
      text: payload.text,
    });

    if (error) {
      const statusCode = Number((error as { statusCode?: number }).statusCode ?? 0);
      const msg = sanitizeErrorMessage(error.message || 'Erreur Resend');
      if (statusCode === 400 || statusCode === 401 || statusCode === 403 || statusCode === 422) {
        throw new MailPermanentError(msg);
      }
      throw new Error(msg);
    }

    return { provider: 'resend', messageId: data?.id };
  }
}

export class DryRunMailProvider implements MailProvider {
  readonly name = 'dry-run' as const;

  async send(payload: OutboxSendPayload): Promise<MailSendResult> {
    sanitizeRecipientEmail(payload.to);
    return {
      provider: 'dry-run',
      messageId: `dry-run-${Date.now()}`,
    };
  }
}

import { createHash } from 'crypto';
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

// Clés internes immuables : les tokens ne sont jamais journalisés en clair.
export const paydunyaIntentKey = (token: string) =>
  `pd_intent_${createHash('sha256').update(token).digest('hex')}`;
export const paydunyaSettlementKey = (token: string) =>
  `pd_settled_${createHash('sha256').update(token).digest('hex')}`;
export const PAYMENT_RECORD_EXPIRY = new Date('9999-12-31T00:00:00.000Z');

// Une ligne unique par commande sert de verrou durable à la création d'une facture.
export const paydunyaOrderSlotKey = (orderId: string) =>
  `pd_order_${createHash('sha256').update(orderId).digest('hex')}`;
export const PAYDUNYA_SLOT_READY = 'paydunya/order/ready';
export const PAYDUNYA_SLOT_CREATING = 'paydunya/order/creating';
export const paydunyaActiveSlotPath = (token: string) =>
  `paydunya/order/active/${createHash('sha256').update(token).digest('hex')}`;

export async function assertNoPayableInvoice(tx: Prisma.TransactionClient, orderId: string) {
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
  const slot = await tx.idempotencyKey.findUnique({ where: { key: paydunyaOrderSlotKey(orderId) } });
  if (!slot || slot.path !== PAYDUNYA_SLOT_READY) {
    throw new BadRequestException('Une facture peut encore être payable : vérification manuelle requise avant annulation.');
  }
}

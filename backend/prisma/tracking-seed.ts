import type { Prisma, PrismaClient } from '@prisma/client';

/**
 * Traces de traitements — les métadonnées de PROCESSUS.
 * =========================================================================
 * La plateforme exécute des flux qu'on ne voit pas : commande, encaissement,
 * envoi d'e-mail, message vendeur, publication de produit. Chacun laisse une
 * trace (`ProcessEvent`) : c'est ce qui permet de diagnostiquer en minutes un
 * « mon paiement n'est pas passé » ou « mon import n'a pas marché ».
 *
 * Ce module est partagé entre le seed complet (`prisma/seed.ts`) et le script
 * ciblé (`prisma/seed-tracking.ts`) : les deux produisent exactement les
 * mêmes traces.
 */

/** Échecs réalistes — ce sont eux qui justifient l'écran de suivi. */
export const FAILURE_SAMPLES: Array<{
  kind: string;
  label: string;
  errorCode: string;
  errorMessage: string;
  hoursAgo: number;
}> = [
  {
    kind: 'email.retry',
    label: 'ORDER_CONFIRMATION_BUYER → client',
    errorCode: 'SEND_ERROR',
    errorMessage: 'SMTP 421 : connexion refusée par le serveur relais',
    hoursAgo: 2,
  },
  {
    kind: 'email.dead',
    label: 'STORE_APPROVED → vendeur',
    errorCode: 'PERMANENT_ERROR',
    errorMessage: 'Destinataire invalide (550) — envoi abandonné après 5 tentatives',
    hoursAgo: 5,
  },
  {
    kind: 'payment.failed',
    label: 'Commande paydunya-4821 — tentative de règlement',
    errorCode: 'PAYDUNYA_REJECTED',
    errorMessage: 'Règlement refusé : solde insuffisant',
    hoursAgo: 9,
  },
  {
    kind: 'email.retry',
    label: 'DISPUTE_OPENED → vendeur',
    errorCode: 'SEND_ERROR',
    errorMessage: 'Délai d’expiration du fournisseur dépassé',
    hoursAgo: 20,
  },
  {
    kind: 'import.failed',
    label: 'Import produits — boutique seed-boutique-0117',
    errorCode: 'ROWS_REJECTED',
    errorMessage: '18 lignes rejetées : prix manquant ou catégorie inconnue',
    hoursAgo: 30,
  },
];

export type GenerateOptions = {
  /** Générateur d'aléatoire (le seed passe son PRNG déterministe). */
  random?: () => number;
  /** Nombre de commandes historicisées. */
  orderLimit?: number;
  /** Nombre de commandes encore « en cours de finalisation » sur les 24 h. */
  recentBatch?: number;
  /** Nombre de messages Sellers trackés. */
  messageLimit?: number;
  /** Nombre de publications de produit tracées. */
  productLimit?: number;
};

/**
 * Rejoue l'historique des traitements sur les commandes de démonstration :
 * création, encaissement, envoi, plus quelques échecs réalistes et l'activité
 * des dernières 24 h (relances, confirmations tardives).
 *
 * Renvoie le nombre de traces écrites.
 */
export async function generateProcessEvents(
  prisma: PrismaClient,
  options: GenerateOptions = {},
): Promise<number> {
  const random = options.random ?? Math.random;
  const orderLimit = options.orderLimit ?? 600;
  const recentBatch = options.recentBatch ?? 18;
  const messageLimit = options.messageLimit ?? 40;
  const productLimit = options.productLimit ?? 24;

  const orders = await prisma.order.findMany({
    select: {
      id: true,
      reference: true,
      boutiqueId: true,
      userId: true,
      total: true,
      paidAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: orderLimit,
  });

  const events: Prisma.ProcessEventCreateManyInput[] = [];

  /* -- 1. Historique des commandes ------------------------------------- */
  for (const order of orders) {
    events.push({
      kind: 'order.created',
      status: 'SUCCESS',
      label: `Commande #${order.reference}`,
      durationMs: 40 + Math.round(random() * 260),
      actorId: order.userId,
      actorRole: order.userId ? 'CUSTOMER' : 'GUEST',
      boutiqueId: order.boutiqueId,
      targetType: 'order',
      targetId: order.id,
      context: {
        reference: order.reference,
        amount: Number(order.total),
        currency: 'XOF',
      },
      createdAt: order.createdAt,
    });

    if (order.paidAt) {
      events.push({
        kind: 'payment.settled',
        status: 'SUCCESS',
        label: `Commande #${order.reference} encaissée`,
        durationMs: 220 + Math.round(random() * 900),
        actorId: order.userId,
        actorRole: 'CUSTOMER',
        boutiqueId: order.boutiqueId,
        targetType: 'order',
        targetId: order.id,
        context: {
          reference: order.reference,
          amount: Number(order.total),
          currency: 'XOF',
          provider: 'PAYDUNYA',
        },
        createdAt: order.paidAt,
      });
    }

    if (random() > 0.45) {
      events.push({
        kind: 'email.sent',
        status: 'SUCCESS',
        label: 'ORDER_PAID_SELLER → vendeur',
        durationMs: 120 + Math.round(random() * 700),
        actorRole: 'SYSTEM',
        boutiqueId: order.boutiqueId,
        targetType: 'order',
        targetId: order.id,
        context: { eventType: 'ORDER_PAID_SELLER', provider: 'smtp' },
        createdAt: new Date(
          (order.paidAt ?? order.createdAt).getTime() + 4000,
        ),
      });
    }
  }

  /* -- 2. Activité des dernières 24 h ---------------------------------- */
  /*
   * La plateforme ne s'arrête jamais : les dernières commandes sont encore en
   * cours de finalisation (confirmation au client, encaissement tardif). Ces
   * traces sont datées du jour — c'est ce que l'administrateur voit en
   * ouvrant l'écran.
   */
  const now = Date.now();
  for (const order of orders.slice(0, recentBatch)) {
    events.push({
      kind: 'email.sent',
      status: 'SUCCESS',
      label: 'ORDER_CONFIRMATION_BUYER → client',
      durationMs: 90 + Math.round(random() * 420),
      actorRole: 'SYSTEM',
      boutiqueId: order.boutiqueId,
      targetType: 'order',
      targetId: order.id,
      context: {
        eventType: 'ORDER_CONFIRMATION_BUYER',
        provider: 'smtp',
        reference: order.reference,
      },
      createdAt: new Date(now - (1 + random() * 22) * 3600_000),
    });
  }

  /* -- 3. Messages vendeur → client ------------------------------------ */
  const messages = await prisma.message.findMany({
    select: { id: true, createdAt: true, conversation: { select: { boutiqueId: true } } },
    orderBy: { createdAt: 'desc' },
    take: messageLimit,
  });

  for (const message of messages) {
    events.push({
      kind: 'message.sent',
      status: 'SUCCESS',
      label: 'Message vendeur → client',
      durationMs: 30 + Math.round(random() * 180),
      actorRole: 'VENDEUR',
      boutiqueId: message.conversation?.boutiqueId ?? null,
      targetType: 'message',
      targetId: message.id,
      context: { channel: 'marketplace' },
      createdAt: message.createdAt,
    });
  }

  /* -- 4. Publications de produit -------------------------------------- */
  const products = await prisma.product.findMany({
    select: { id: true, name: true, boutiqueId: true },
    orderBy: { createdAt: 'desc' },
    take: productLimit,
  });

  for (const product of products) {
    events.push({
      kind: 'product.published',
      status: 'SUCCESS',
      label: `Produit publié — ${product.name}`,
      durationMs: 180 + Math.round(random() * 520),
      actorRole: 'VENDEUR',
      boutiqueId: product.boutiqueId,
      targetType: 'product',
      targetId: product.id,
      context: { name: product.name },
      createdAt: new Date(now - (1 + random() * 23) * 3600_000),
    });
  }

  /* -- 5. Échecs ------------------------------------------------------- */
  for (const sample of FAILURE_SAMPLES) {
    const order = orders[Math.floor(random() * Math.max(orders.length, 1))];
    events.push({
      kind: sample.kind,
      status: 'FAILURE',
      label: sample.label,
      durationMs: 300 + Math.round(random() * 1500),
      actorRole: 'SYSTEM',
      boutiqueId: order?.boutiqueId ?? null,
      targetType: order ? 'order' : 'boutique',
      targetId: order?.id ?? null,
      errorCode: sample.errorCode,
      errorMessage: sample.errorMessage,
      createdAt: new Date(now - sample.hoursAgo * 3600_000),
    });
  }

  for (let i = 0; i < events.length; i += 500) {
    await prisma.processEvent.createMany({
      data: events.slice(i, i + 500),
    });
  }

  return events.length;
}

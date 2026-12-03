-- ============================================================================
-- Trafic mesuré — les visites réelles de la vitrine
-- ----------------------------------------------------------------------------
-- Les tableaux de bord déduisaient les « visiteurs » des commandes : on ne
-- pouvait pas distinguer une personne qui regarde d'une personne qui achète.
-- Un « trafic » calculé à partir des ventes ne dit rien du marché qui n'a
-- pas converti.
--
-- Ce que change cette migration :
--   1. `TrafficEvent` arrive : chaque affichage de page est compté, avec le
--      contexte qui l'a produit (boutique, produit, univers), le visiteur
--      anonyme, la session, l'appareil et le référent. Aucune IP, aucune
--      donnée personnelle : seulement un identifiant local anonyme.
--   2. `Order.sessionId` relie la commande à la session qui l'a produite :
--      c'est ce qui rend la conversion mesurable (session → commande).
-- ============================================================================

CREATE TABLE "TrafficEvent" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'page_view',
    "path" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT,
    "boutiqueId" TEXT,
    "productId" TEXT,
    "categorySlug" TEXT,
    "referrer" TEXT,
    "device" TEXT,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrafficEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TrafficEvent_createdAt_idx" ON "TrafficEvent"("createdAt");
CREATE INDEX "TrafficEvent_visitorId_createdAt_idx" ON "TrafficEvent"("visitorId", "createdAt");
CREATE INDEX "TrafficEvent_sessionId_createdAt_idx" ON "TrafficEvent"("sessionId", "createdAt");
CREATE INDEX "TrafficEvent_kind_createdAt_idx" ON "TrafficEvent"("kind", "createdAt");
CREATE INDEX "TrafficEvent_boutiqueId_createdAt_idx" ON "TrafficEvent"("boutiqueId", "createdAt");
CREATE INDEX "TrafficEvent_productId_createdAt_idx" ON "TrafficEvent"("productId", "createdAt");

ALTER TABLE "TrafficEvent"
    ADD CONSTRAINT "TrafficEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TrafficEvent"
    ADD CONSTRAINT "TrafficEvent_boutiqueId_fkey"
    FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TrafficEvent"
    ADD CONSTRAINT "TrafficEvent_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- La commande porte la session qui l'a produite : la conversion devient
-- mesurable (une session qui a commandé, pas un téléphone qui a commandé).
ALTER TABLE "Order" ADD COLUMN "sessionId" TEXT;
CREATE INDEX "Order_sessionId_idx" ON "Order"("sessionId");

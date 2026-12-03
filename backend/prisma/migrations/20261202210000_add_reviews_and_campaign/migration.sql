-- ============================================================================
-- Avis clients vérifiés + attribution de campagne
-- ----------------------------------------------------------------------------
-- Deux manques comblés :
--
--   1. Les avisclients s'affichaient sur la fiche produit, mais rien ne
--      pouvait en écrire : le modèle ne kneweven pas qui l'avait laissé, ni si
--      l'acheteur avait vraiment acheté. Un avis est désormais rattaché à
--      un client authentifié et marqué « achat vérifié » s'il existe une
--      commande payée portant ce produit. Un avis par client et par produit :
--      on met à jour au lieu de dupliquer.
--
--   2. Le trafic mesuré captait le référent, mais pas la campagne : impossible
--      de savoir d'où venait une visite (« lien Facebook », « campagne de
--     .launch »). Trois valeurs seulement sont conservées — source, medium,
--      campagne — jamais l'URL complète ni les paramètres de suivi
--      publicitaire.
-- ============================================================================

-- Avis : client authentifié + achat vérifié
ALTER TABLE "Review" ADD COLUMN "userId" TEXT;
ALTER TABLE "Review" ADD COLUMN "verifiedPurchase" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "Review_productId_userId_key" ON "Review"("productId", "userId");
CREATE INDEX "Review_userId_idx" ON "Review"("userId");

ALTER TABLE "Review"
    ADD CONSTRAINT "Review_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Trafic : attribution de campagne
ALTER TABLE "TrafficEvent" ADD COLUMN "utmSource" TEXT;
ALTER TABLE "TrafficEvent" ADD COLUMN "utmMedium" TEXT;
ALTER TABLE "TrafficEvent" ADD COLUMN "utmCampaign" TEXT;

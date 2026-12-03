-- ============================================================================
-- Retrait de la taxonomie de plateforme + suivi des traitements
-- ----------------------------------------------------------------------------
-- ZennShop est un marché de boutiques : chaque boutique définit ses propres
-- catégories et les gère comme elle l'entend. La plateforme n'impose donc
-- AUCUNE taxonomie de produits.
--
-- Ce que change cette migration :
--   1. `CategoryAttribute` n'est plus rattaché à une catégorie de plateforme
--      mais à une catégorie DE BOUTIQUE. Les rattachements existants sont
--      repris par slug (PlatformCategory.slug = Category.slug) : aucune
--      donnée n'est perdue, chaque boutique garde le schéma qui correspondait
--      à sa propre catégorie.
--   2. La table `PlatformCategory` et la colonne `Product.platformCategoryId`
--      disparaissent : plus de catégorie imposée par la plateforme.
--   3. `ProcessEvent` arrive : la trace des traitements (paiements, commandes,
--      envois, imports…). C'est ce qui permet de diagnostiquer en minutes un
--      « mon import n'a pas marché » ou « mon paiement n'est pas passé ».
-- ============================================================================

-- --- 1. Le schéma d'attributs revient à la catégorie de boutique -----------
CREATE TABLE "CategoryAttribute_new" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "attributeDefinitionId" TEXT NOT NULL,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CategoryAttribute_new_pkey" PRIMARY KEY ("id")
);

-- Reprise : un même schéma s'applique à toutes les catégories de boutique
-- qui portent le slug correspondant.
INSERT INTO "CategoryAttribute_new" ("id", "categoryId", "attributeDefinitionId", "isRequired", "displayOrder")
SELECT ca."id" || '-' || c."id",
       c."id",
       ca."attributeDefinitionId",
       ca."isRequired",
       ca."displayOrder"
FROM "CategoryAttribute" ca
JOIN "PlatformCategory" pc ON pc."id" = ca."platformCategoryId"
JOIN "Category" c ON c."slug" = pc."slug";

DROP TABLE "CategoryAttribute";
ALTER TABLE "CategoryAttribute_new" RENAME TO "CategoryAttribute";
ALTER TABLE "CategoryAttribute" RENAME CONSTRAINT "CategoryAttribute_new_pkey" TO "CategoryAttribute_pkey";

CREATE UNIQUE INDEX "CategoryAttribute_categoryId_attributeDefinitionId_key"
    ON "CategoryAttribute"("categoryId", "attributeDefinitionId");
CREATE INDEX "CategoryAttribute_attributeDefinitionId_idx"
    ON "CategoryAttribute"("attributeDefinitionId");

ALTER TABLE "CategoryAttribute"
    ADD CONSTRAINT "CategoryAttribute_categoryId_fkey"
    FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CategoryAttribute"
    ADD CONSTRAINT "CategoryAttribute_attributeDefinitionId_fkey"
    FOREIGN KEY ("attributeDefinitionId") REFERENCES "AttributeDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- --- 2. Fin de la taxonomie de plateforme ---------------------------------
ALTER TABLE "Product" DROP COLUMN "platformCategoryId";
DROP TABLE "PlatformCategory";

-- --- 3. Suivi des traitements (métadonnées de processus) --------------------
CREATE TYPE "ProcessStatus" AS ENUM ('SUCCESS', 'FAILURE', 'PENDING', 'RUNNING');

CREATE TABLE "ProcessEvent" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" "ProcessStatus" NOT NULL DEFAULT 'SUCCESS',
    "label" TEXT,
    "durationMs" INTEGER,
    "actorId" TEXT,
    "actorRole" TEXT,
    "boutiqueId" TEXT,
    "targetType" TEXT,
    "targetId" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "context" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProcessEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProcessEvent_kind_createdAt_idx" ON "ProcessEvent"("kind", "createdAt");
CREATE INDEX "ProcessEvent_status_createdAt_idx" ON "ProcessEvent"("status", "createdAt");
CREATE INDEX "ProcessEvent_boutiqueId_createdAt_idx" ON "ProcessEvent"("boutiqueId", "createdAt");
CREATE INDEX "ProcessEvent_createdAt_idx" ON "ProcessEvent"("createdAt");

ALTER TABLE "ProcessEvent"
    ADD CONSTRAINT "ProcessEvent_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProcessEvent"
    ADD CONSTRAINT "ProcessEvent_boutiqueId_fkey"
    FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE CASCADE ON UPDATE CASCADE;

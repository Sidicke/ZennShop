-- AlterEnum
ALTER TYPE "StoragePurpose" ADD VALUE IF NOT EXISTS 'SHOP_CERTIFICATION_DOC';

-- CreateEnum
CREATE TYPE "ShopCertificationStatus" AS ENUM ('NOT_REQUESTED', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'NEEDS_MORE_INFO', 'REVOKED');

-- AlterTable: séparation explicite de la certification de boutique (toujours NOT_REQUESTED par défaut, jamais auto-certifiée)
ALTER TABLE "Boutique" ADD COLUMN "certificationStatus" "ShopCertificationStatus" NOT NULL DEFAULT 'NOT_REQUESTED';

-- CreateTable
CREATE TABLE "ShopCertificationDossier" (
    "id" TEXT NOT NULL,
    "boutiqueId" TEXT NOT NULL,
    "status" "ShopCertificationStatus" NOT NULL DEFAULT 'NOT_REQUESTED',
    "businessSummary" TEXT,
    "criteriaSnapshot" JSONB,
    "submittedAt" TIMESTAMP(3),
    "lastReviewedAt" TIMESTAMP(3),
    "lastReviewerId" TEXT,
    "decisionReason" TEXT,
    "revokedAt" TIMESTAMP(3),
    "revocationReason" TEXT,
    "submissionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopCertificationDossier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopCertificationDocument" (
    "id" TEXT NOT NULL,
    "boutiqueId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "storedObjectId" TEXT,
    "storageKey" TEXT,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "rejectionReason" TEXT,
    "legalHold" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopCertificationDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ShopCertificationDossier_boutiqueId_key" ON "ShopCertificationDossier"("boutiqueId");
CREATE INDEX "ShopCertificationDossier_status_updatedAt_idx" ON "ShopCertificationDossier"("status", "updatedAt");
CREATE UNIQUE INDEX "ShopCertificationDocument_storedObjectId_key" ON "ShopCertificationDocument"("storedObjectId");
CREATE INDEX "ShopCertificationDocument_boutiqueId_idx" ON "ShopCertificationDocument"("boutiqueId");

-- AddForeignKey
ALTER TABLE "ShopCertificationDossier" ADD CONSTRAINT "ShopCertificationDossier_boutiqueId_fkey" FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopCertificationDocument" ADD CONSTRAINT "ShopCertificationDocument_boutiqueId_fkey" FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShopCertificationDocument" ADD CONSTRAINT "ShopCertificationDocument_storedObjectId_fkey" FOREIGN KEY ("storedObjectId") REFERENCES "StoredObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Migration non destructive des dossiers KYC historiques :
-- Les boutiques historiquement marquées VERIFIED conservent leur éligibilité KYC dans KycDossier,
-- tout en restant NOT_REQUESTED pour la certification publique facultative.
INSERT INTO "KycDossier" ("id", "boutiqueId", "sellerType", "status", "submittedAt", "lastReviewedAt", "submissionCount", "createdAt", "updatedAt")
SELECT
  'kyc_' || b."id",
  b."id",
  'INDIVIDUAL',
  'APPROVED'::"KycDossierStatus",
  b."createdAt",
  b."updatedAt",
  1,
  b."createdAt",
  NOW()
FROM "Boutique" b
LEFT JOIN "KycDossier" k ON k."boutiqueId" = b."id"
WHERE b."verificationStatus" = 'VERIFIED' AND k."id" IS NULL;

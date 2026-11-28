-- Mission 06.8 + 06.8.1 : KYC 3 étapes par propriétaire, certification progressive, rétention & notifications idempotentes

-- 1. Boutique : colonnes certification progressive
ALTER TABLE "Boutique"
  ADD COLUMN IF NOT EXISTS "certificationRequiredAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "certificationGraceDeadlineAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "certificationMandatoryReason" TEXT,
  ADD COLUMN IF NOT EXISTS "certificationReminderSentAt" TIMESTAMP(3);

-- 2. VerificationDocument : ownerId, documentSide, replacedAt, replacedByDocId
ALTER TABLE "VerificationDocument"
  ADD COLUMN IF NOT EXISTS "ownerId" TEXT,
  ADD COLUMN IF NOT EXISTS "documentSide" TEXT,
  ADD COLUMN IF NOT EXISTS "replacedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "replacedByDocId" TEXT;

CREATE INDEX IF NOT EXISTS "VerificationDocument_ownerId_idx" ON "VerificationDocument"("ownerId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'VerificationDocument_ownerId_fkey'
  ) THEN
    ALTER TABLE "VerificationDocument"
      ADD CONSTRAINT "VerificationDocument_ownerId_fkey"
      FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. StoredObject : rétention, legalHoldReason, deletionStatus, tentatives
ALTER TABLE "StoredObject"
  ADD COLUMN IF NOT EXISTS "legalHoldReason" TEXT,
  ADD COLUMN IF NOT EXISTS "retentionUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletionScheduledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletionStatus" TEXT NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "deletionAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lastDeletionError" TEXT,
  ADD COLUMN IF NOT EXISTS "replacedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "StoredObject_deletionStatus_deletionScheduledAt_idx"
  ON "StoredObject"("deletionStatus", "deletionScheduledAt");

-- 4. KycDossier : ownerId + étape 1 + étape 2 + étape 3
ALTER TABLE "KycDossier"
  ADD COLUMN IF NOT EXISTS "ownerId" TEXT,
  ADD COLUMN IF NOT EXISTS "firstName" TEXT,
  ADD COLUMN IF NOT EXISTS "lastName" TEXT,
  ADD COLUMN IF NOT EXISTS "birthDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "country" TEXT,
  ADD COLUMN IF NOT EXISTS "city" TEXT,
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "email" TEXT,
  ADD COLUMN IF NOT EXISTS "idDocumentType" TEXT,
  ADD COLUMN IF NOT EXISTS "privacyAcceptedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "KycDossier_ownerId_idx" ON "KycDossier"("ownerId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'KycDossier_ownerId_fkey'
  ) THEN
    ALTER TABLE "KycDossier"
      ADD CONSTRAINT "KycDossier_ownerId_fkey"
      FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Backfill non destructif de ownerId sur KycDossier et VerificationDocument
UPDATE "KycDossier" k
SET "ownerId" = b."ownerId"
FROM "Boutique" b
WHERE k."boutiqueId" = b."id" AND k."ownerId" IS NULL;

UPDATE "VerificationDocument" d
SET "ownerId" = b."ownerId"
FROM "Boutique" b
WHERE d."boutiqueId" = b."id" AND d."ownerId" IS NULL;

-- 5. Notification : idempotencyKey unique
ALTER TABLE "Notification"
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Notification_idempotencyKey_key"
  ON "Notification"("idempotencyKey");

-- 6. AdminNotification
CREATE TABLE IF NOT EXISTS "AdminNotification" (
  "id" TEXT NOT NULL,
  "idempotencyKey" TEXT,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT,
  "targetType" TEXT,
  "targetId" TEXT,
  "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AdminNotification_idempotencyKey_key"
  ON "AdminNotification"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "AdminNotification_readAt_createdAt_idx"
  ON "AdminNotification"("readAt", "createdAt");
CREATE INDEX IF NOT EXISTS "AdminNotification_createdAt_idx"
  ON "AdminNotification"("createdAt");

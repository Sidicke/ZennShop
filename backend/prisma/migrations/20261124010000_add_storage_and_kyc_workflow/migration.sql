-- CreateEnum
CREATE TYPE "StorageVisibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "StoredObjectStatus" AS ENUM ('PENDING_UPLOAD', 'QUARANTINE', 'ACTIVE', 'REJECTED', 'DELETED');

-- CreateEnum
CREATE TYPE "StoragePurpose" AS ENUM ('PRODUCT_IMAGE', 'BOUTIQUE_LOGO', 'BOUTIQUE_COVER', 'USER_AVATAR', 'KYC_DOCUMENT', 'DISPUTE_EVIDENCE');

-- CreateEnum
CREATE TYPE "KycDossierStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'NEEDS_MORE_INFO', 'RESUBMITTED');

-- CreateEnum
CREATE TYPE "KycSellerType" AS ENUM ('INDIVIDUAL', 'COMPANY');

-- AlterTable
ALTER TABLE "VerificationDocument"
  ALTER COLUMN "url" SET DEFAULT '',
  ADD COLUMN "storedObjectId" TEXT,
  ADD COLUMN "storageKey" TEXT,
  ADD COLUMN "mimeType" TEXT,
  ADD COLUMN "sizeBytes" INTEGER,
  ADD COLUMN "rejectionReason" TEXT,
  ADD COLUMN "expiresAt" TIMESTAMP(3),
  ADD COLUMN "legalHold" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "StoredObject" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "boutiqueId" TEXT,
    "purpose" "StoragePurpose" NOT NULL,
    "visibility" "StorageVisibility" NOT NULL,
    "bucket" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "publicUrl" TEXT,
    "declaredMimeType" TEXT NOT NULL,
    "detectedMimeType" TEXT,
    "declaredSizeBytes" INTEGER NOT NULL,
    "actualSizeBytes" INTEGER,
    "width" INTEGER,
    "height" INTEGER,
    "sha256" TEXT,
    "status" "StoredObjectStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
    "rejectionReason" TEXT,
    "legalHold" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoredObject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KycDossier" (
    "id" TEXT NOT NULL,
    "boutiqueId" TEXT NOT NULL,
    "sellerType" "KycSellerType" NOT NULL DEFAULT 'INDIVIDUAL',
    "status" "KycDossierStatus" NOT NULL DEFAULT 'DRAFT',
    "legalName" TEXT,
    "registrationNo" TEXT,
    "businessAddress" TEXT,
    "taxId" TEXT,
    "submittedAt" TIMESTAMP(3),
    "lastReviewedAt" TIMESTAMP(3),
    "lastReviewerId" TEXT,
    "decisionReason" TEXT,
    "submissionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KycDossier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VerificationDocument_storedObjectId_key" ON "VerificationDocument"("storedObjectId");
CREATE INDEX "VerificationDocument_boutiqueId_type_idx" ON "VerificationDocument"("boutiqueId", "type");
CREATE UNIQUE INDEX "StoredObject_objectKey_key" ON "StoredObject"("objectKey");
CREATE INDEX "StoredObject_ownerId_createdAt_idx" ON "StoredObject"("ownerId", "createdAt");
CREATE INDEX "StoredObject_boutiqueId_purpose_idx" ON "StoredObject"("boutiqueId", "purpose");
CREATE INDEX "StoredObject_status_expiresAt_idx" ON "StoredObject"("status", "expiresAt");
CREATE UNIQUE INDEX "KycDossier_boutiqueId_key" ON "KycDossier"("boutiqueId");
CREATE INDEX "KycDossier_status_updatedAt_idx" ON "KycDossier"("status", "updatedAt");

-- AddForeignKey
ALTER TABLE "VerificationDocument" ADD CONSTRAINT "VerificationDocument_storedObjectId_fkey" FOREIGN KEY ("storedObjectId") REFERENCES "StoredObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StoredObject" ADD CONSTRAINT "StoredObject_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoredObject" ADD CONSTRAINT "StoredObject_boutiqueId_fkey" FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KycDossier" ADD CONSTRAINT "KycDossier_boutiqueId_fkey" FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE CASCADE ON UPDATE CASCADE;

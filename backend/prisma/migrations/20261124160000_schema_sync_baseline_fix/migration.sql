-- Synchronisation idempotente des tables/colonnes historiques créées hors migrations avant l'audit 07.3.1

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'WithdrawalStatus') THEN
    CREATE TYPE "WithdrawalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TeamMemberRole') THEN
    CREATE TYPE "TeamMemberRole" AS ENUM ('ADMIN', 'EDITOR', 'VIEWER');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TeamMemberStatus') THEN
    CREATE TYPE "TeamMemberStatus" AS ENUM ('PENDING', 'ACTIVE', 'REVOKED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RefundStatus') THEN
    CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'VENDOR_REPLIED', 'REVIEWING', 'APPROVED', 'REJECTED', 'COMPLETED');
  END IF;
END $$;

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'WHATSAPP_CONFIRMED';

DROP INDEX IF EXISTS "User_phone_key";

ALTER TABLE "Boutique" ADD COLUMN IF NOT EXISTS "monthlyGoalFcfa" DECIMAL(14,2) NOT NULL DEFAULT 0;

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "address" TEXT,
  ADD COLUMN IF NOT EXISTS "commissionAmount" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "commissionRate" DECIMAL(5,2),
  ADD COLUMN IF NOT EXISTS "deliveryContact" TEXT,
  ADD COLUMN IF NOT EXISTS "netAmount" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "planAtPurchase" TEXT,
  ADD COLUMN IF NOT EXISTS "pointsUsed" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "authProvider" TEXT DEFAULT 'LOCAL',
  ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "defaultAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "defaultCity" TEXT,
  ADD COLUMN IF NOT EXISTS "defaultPaymentMethod" "PaymentMethod",
  ADD COLUMN IF NOT EXISTS "facebookId" TEXT,
  ADD COLUMN IF NOT EXISTS "googleId" TEXT,
  ADD COLUMN IF NOT EXISTS "pointsBalance" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "referralCode" TEXT,
  ADD COLUMN IF NOT EXISTS "referredById" TEXT;

ALTER TABLE "User" ALTER COLUMN "password" DROP NOT NULL;

CREATE TABLE IF NOT EXISTS "PointTransaction" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "orderId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PointTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "WithdrawalRequest" (
  "id" TEXT NOT NULL,
  "boutiqueId" TEXT NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3),
  "paymentInfo" TEXT,
  CONSTRAINT "WithdrawalRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "IdempotencyKey" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "statusCode" INTEGER NOT NULL,
  "responseBody" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IdempotencyKey_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "TeamMember" (
  "id" TEXT NOT NULL,
  "boutiqueId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "name" TEXT,
  "role" "TeamMemberRole" NOT NULL DEFAULT 'EDITOR',
  "status" "TeamMemberStatus" NOT NULL DEFAULT 'PENDING',
  "userId" TEXT,
  "invitedById" TEXT,
  "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acceptedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RefundRequest" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "clientId" TEXT NOT NULL,
  "boutiqueId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "description" TEXT,
  "evidenceUrl" TEXT,
  "vendorComment" TEXT,
  "vendorRepliedAt" TIMESTAMP(3),
  "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
  "adminNotes" TEXT,
  "resolutionText" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RefundRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PointTransaction_userId_idx" ON "PointTransaction"("userId");
CREATE INDEX IF NOT EXISTS "WithdrawalRequest_boutiqueId_idx" ON "WithdrawalRequest"("boutiqueId");
CREATE UNIQUE INDEX IF NOT EXISTS "IdempotencyKey_key_key" ON "IdempotencyKey"("key");
CREATE INDEX IF NOT EXISTS "IdempotencyKey_key_idx" ON "IdempotencyKey"("key");
CREATE INDEX IF NOT EXISTS "IdempotencyKey_expiresAt_idx" ON "IdempotencyKey"("expiresAt");
CREATE INDEX IF NOT EXISTS "TeamMember_boutiqueId_idx" ON "TeamMember"("boutiqueId");
CREATE INDEX IF NOT EXISTS "TeamMember_email_idx" ON "TeamMember"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "TeamMember_boutiqueId_email_key" ON "TeamMember"("boutiqueId", "email");
CREATE UNIQUE INDEX IF NOT EXISTS "RefundRequest_orderId_key" ON "RefundRequest"("orderId");
CREATE UNIQUE INDEX IF NOT EXISTS "Boutique_name_key" ON "Boutique"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "User_googleId_key" ON "User"("googleId");
CREATE UNIQUE INDEX IF NOT EXISTS "User_facebookId_key" ON "User"("facebookId");
CREATE UNIQUE INDEX IF NOT EXISTS "User_referralCode_key" ON "User"("referralCode");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'User_referredById_fkey') THEN
    ALTER TABLE "User" ADD CONSTRAINT "User_referredById_fkey" FOREIGN KEY ("referredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PointTransaction_userId_fkey') THEN
    ALTER TABLE "PointTransaction" ADD CONSTRAINT "PointTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WithdrawalRequest_boutiqueId_fkey') THEN
    ALTER TABLE "WithdrawalRequest" ADD CONSTRAINT "WithdrawalRequest_boutiqueId_fkey" FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TeamMember_boutiqueId_fkey') THEN
    ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_boutiqueId_fkey" FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TeamMember_invitedById_fkey') THEN
    ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TeamMember_userId_fkey') THEN
    ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RefundRequest_boutiqueId_fkey') THEN
    ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_boutiqueId_fkey" FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RefundRequest_clientId_fkey') THEN
    ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RefundRequest_orderId_fkey') THEN
    ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

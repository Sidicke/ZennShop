-- CreateEnum
CREATE TYPE "FinancialVoucherType" AS ENUM ('WITHDRAWAL', 'REFUND');

-- CreateTable
CREATE TABLE "FinancialVoucher" (
    "id" TEXT NOT NULL,
    "voucherType" "FinancialVoucherType" NOT NULL,
    "voucherNumber" TEXT NOT NULL,
    "verificationToken" TEXT NOT NULL,
    "withdrawalId" TEXT,
    "refundId" TEXT,
    "boutiqueId" TEXT NOT NULL,
    "userId" TEXT,
    "statusLabel" TEXT NOT NULL,
    "externalConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot" JSONB NOT NULL,
    "pdf" BYTEA NOT NULL,

    CONSTRAINT "FinancialVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalAcceptance" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "orderId" TEXT,
    "boutiqueId" TEXT,
    "documentSlug" TEXT NOT NULL,
    "documentTitle" TEXT NOT NULL,
    "documentVersion" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipHash" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "LegalAcceptance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinancialVoucher_voucherNumber_key" ON "FinancialVoucher"("voucherNumber");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialVoucher_verificationToken_key" ON "FinancialVoucher"("verificationToken");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialVoucher_withdrawalId_key" ON "FinancialVoucher"("withdrawalId");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialVoucher_refundId_key" ON "FinancialVoucher"("refundId");

-- CreateIndex
CREATE INDEX "FinancialVoucher_voucherType_issuedAt_idx" ON "FinancialVoucher"("voucherType", "issuedAt");

-- CreateIndex
CREATE INDEX "FinancialVoucher_boutiqueId_issuedAt_idx" ON "FinancialVoucher"("boutiqueId", "issuedAt");

-- CreateIndex
CREATE INDEX "LegalAcceptance_userId_acceptedAt_idx" ON "LegalAcceptance"("userId", "acceptedAt");

-- CreateIndex
CREATE INDEX "LegalAcceptance_userId_documentSlug_idx" ON "LegalAcceptance"("userId", "documentSlug");

-- CreateIndex
CREATE INDEX "LegalAcceptance_orderId_idx" ON "LegalAcceptance"("orderId");

-- CreateIndex
CREATE INDEX "LegalAcceptance_boutiqueId_idx" ON "LegalAcceptance"("boutiqueId");

-- AddForeignKey
ALTER TABLE "FinancialVoucher" ADD CONSTRAINT "FinancialVoucher_withdrawalId_fkey" FOREIGN KEY ("withdrawalId") REFERENCES "WithdrawalRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialVoucher" ADD CONSTRAINT "FinancialVoucher_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "RefundRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialVoucher" ADD CONSTRAINT "FinancialVoucher_boutiqueId_fkey" FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAcceptance" ADD CONSTRAINT "LegalAcceptance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalAcceptance" ADD CONSTRAINT "LegalAcceptance_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

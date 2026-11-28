CREATE TABLE "Receipt" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "paymentReference" TEXT NOT NULL,
  "receiptNumber" TEXT NOT NULL,
  "verificationToken" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "snapshot" JSONB NOT NULL,
  "pdf" BYTEA NOT NULL,
  CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Receipt_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Receipt_orderId_key" ON "Receipt"("orderId");
CREATE UNIQUE INDEX "Receipt_paymentReference_key" ON "Receipt"("paymentReference");
CREATE UNIQUE INDEX "Receipt_receiptNumber_key" ON "Receipt"("receiptNumber");
CREATE UNIQUE INDEX "Receipt_verificationToken_key" ON "Receipt"("verificationToken");
CREATE FUNCTION receipt_immutable() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'Receipt is immutable'; END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER receipt_no_update_delete BEFORE UPDATE OR DELETE ON "Receipt" FOR EACH ROW EXECUTE FUNCTION receipt_immutable();
CREATE TRIGGER receipt_no_truncate BEFORE TRUNCATE ON "Receipt" FOR EACH STATEMENT EXECUTE FUNCTION receipt_immutable();

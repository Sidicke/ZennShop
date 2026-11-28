-- Ajout uniquement : aucun solde historique n'est fabriqué ou modifié.
CREATE TABLE "FinancialEntry" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "boutiqueId" TEXT NOT NULL,
  "operationType" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "movementType" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "amount" DECIMAL(14,2) NOT NULL,
  "balanceDelta" DECIMAL(14,2) NOT NULL,
  "reversalOfId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinancialEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FinancialEntry_amount_check" CHECK ("amount" >= 0),
  CONSTRAINT "FinancialEntry_currency_check" CHECK ("currency" = 'XOF'),
  CONSTRAINT "FinancialEntry_boutiqueId_fkey" FOREIGN KEY ("boutiqueId") REFERENCES "Boutique"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "FinancialEntry_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "FinancialEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FinancialEntry_reference_key" ON "FinancialEntry"("reference");
CREATE UNIQUE INDEX "FinancialEntry_reversalOfId_key" ON "FinancialEntry"("reversalOfId");
CREATE INDEX "FinancialEntry_boutiqueId_createdAt_idx" ON "FinancialEntry"("boutiqueId", "createdAt");
CREATE INDEX "FinancialEntry_operationType_operationId_idx" ON "FinancialEntry"("operationType", "operationId");

CREATE FUNCTION financial_entry_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'FinancialEntry is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER financial_entry_no_update_delete BEFORE UPDATE OR DELETE ON "FinancialEntry"
FOR EACH ROW EXECUTE FUNCTION financial_entry_append_only();
CREATE TRIGGER financial_entry_no_truncate BEFORE TRUNCATE ON "FinancialEntry"
FOR EACH STATEMENT EXECUTE FUNCTION financial_entry_append_only();

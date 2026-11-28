-- Migration: Fix Float → Decimal for financial fields (idempotent sur base vierge)
-- CWE-682: Incorrect Calculation — float types introduce rounding errors
-- on monetary amounts in XOF/FCFA (West African CFA franc, no sub-units)

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Boutique' AND column_name = 'balance'
  ) THEN
    ALTER TABLE "Boutique" ALTER COLUMN "balance" TYPE DECIMAL(14, 2)
      USING "balance"::DECIMAL(14, 2);
  ELSE
    ALTER TABLE "Boutique" ADD COLUMN "balance" DECIMAL(14, 2) NOT NULL DEFAULT 0;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Conversation' AND column_name = 'agreedPrice'
  ) THEN
    ALTER TABLE "Conversation" ALTER COLUMN "agreedPrice" TYPE DECIMAL(14, 2)
      USING "agreedPrice"::DECIMAL(14, 2);
  ELSE
    ALTER TABLE "Conversation" ADD COLUMN "agreedPrice" DECIMAL(14, 2);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'WithdrawalRequest'
  ) THEN
    ALTER TABLE "WithdrawalRequest" ALTER COLUMN "amount" TYPE DECIMAL(14, 2)
      USING "amount"::DECIMAL(14, 2);
  END IF;
END $$;

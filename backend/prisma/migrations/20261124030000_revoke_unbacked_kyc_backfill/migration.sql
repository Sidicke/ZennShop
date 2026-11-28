-- Migration corrective (Mission 06.7.1) :
-- Aucun vendeur ne doit disposer d'un KYC APPROVED uniquement sur la base de l'ancien statut
-- Boutique.verificationStatus = 'VERIFIED' sans justificatif ni décision admin traçable.
--
-- Préserve intégralement :
-- 1. Tous les dossiers KYC créés normalement (id NOT LIKE 'kyc_%') ou disposant d'un lastReviewerId.
-- 2. Tous les dossiers adossés à au moins un VerificationDocument non rejeté (approved/pending)
--    ou à une décision KYC approuvée dans AdminLog.
-- 3. Toutes les commandes, paiements, écritures financières et documents existants.

UPDATE "KycDossier" k
SET
  "status" = 'DRAFT'::"KycDossierStatus",
  "submittedAt" = NULL,
  "lastReviewedAt" = NULL,
  "submissionCount" = 0,
  "decisionReason" = 'Vérification d''identité requise : l''ancien badge boutique ne constitue pas un justificatif KYC.',
  "updatedAt" = NOW()
WHERE k."id" LIKE 'kyc_%'
  AND k."status" = 'APPROVED'::"KycDossierStatus"
  AND k."lastReviewerId" IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "VerificationDocument" vd
    WHERE vd."boutiqueId" = k."boutiqueId"
      AND vd."status" IN ('approved', 'pending')
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "AdminLog" al
    WHERE al."targetId" = k."boutiqueId"
      AND al."action" ILIKE '%kyc%approved%'
  );

-- Garantit qu'aucune boutique sans KYC APPROVED ne conserve une certification publique active
UPDATE "Boutique" b
SET
  "certificationStatus" = 'REVOKED'::"ShopCertificationStatus",
  "updatedAt" = NOW()
WHERE b."certificationStatus" = 'APPROVED'::"ShopCertificationStatus"
  AND NOT EXISTS (
    SELECT 1
    FROM "KycDossier" k
    WHERE k."boutiqueId" = b."id"
      AND k."status" = 'APPROVED'::"KycDossierStatus"
  );

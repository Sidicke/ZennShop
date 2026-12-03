-- ============================================================================
-- Supervision & tracking d'erreurs
-- ----------------------------------------------------------------------------
-- Une plateforme qui encaisse des paiements et des données personnelles doit
-- pouvoir répondre à deux questions sans déboguer à l'aveugle :
--
--   1. « Y a-t-il une erreur en ce moment ? » — le filtre global d'exceptions
--      ne journalise que dans la console du conteneur : hors de la machine,
--      personne ne le voit. Les erreurs non gérées sont donc perdues.
--   2. « Les traitements tournent-ils encore ? » — les workers (e-mails,
--      règlement des ventes, purge KYC) vivent dans le processus de l'API.
--      L'API répond 200 et les workers sont bloqués : rien ne le signale.
--
-- Ce que change cette migration :
--   1. `ErrorReport` arrive : chaque erreur (serveur ou navigateur) est
--      enregistrée, regroupée par signature, avec son compteur d'occurrences.
--      Une erreur non traitée reste visible jusqu'à ce que l'équipe la marque.
--   2. `WorkerHeartbeat` arrive : chaque worker écrit son battement de cœur à
--      chaque cycle. L'écart entre le dernier battement et l'heure courante
--      dit immédiatement si un traitement ne tourne plus.
-- ============================================================================

-- Signalements d'erreur (serveur + navigateur)
CREATE TABLE "ErrorReport" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "occurrences" INTEGER NOT NULL DEFAULT 1,
    "stack" TEXT,
    "context" JSONB,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedBy" TEXT,

    CONSTRAINT "ErrorReport_pkey" PRIMARY KEY ("id")
);

-- Une signature = une ligne : les occurrences ne se multiplient pas.
CREATE UNIQUE INDEX "ErrorReport_fingerprint_key" ON "ErrorReport"("fingerprint");
CREATE INDEX "ErrorReport_kind_lastSeenAt_idx" ON "ErrorReport"("kind", "lastSeenAt");
CREATE INDEX "ErrorReport_resolvedAt_lastSeenAt_idx" ON "ErrorReport"("resolvedAt", "lastSeenAt");
CREATE INDEX "ErrorReport_lastSeenAt_idx" ON "ErrorReport"("lastSeenAt");

-- Preuve de vie des workers
CREATE TABLE "WorkerHeartbeat" (
    "worker" TEXT NOT NULL,
    "lastBeatAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "instance" TEXT,
    "lockedUntil" TIMESTAMP(3),
    "detail" JSONB,

    CONSTRAINT "WorkerHeartbeat_pkey" PRIMARY KEY ("worker")
);

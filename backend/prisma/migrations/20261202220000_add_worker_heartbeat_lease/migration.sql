-- ============================================================================
-- Bail des workers : colonnes manquantes
-- ----------------------------------------------------------------------------
-- La migration `20261202193000_add_error_reports` avait été **éditée après
-- son application** : les colonnes `instance` et `lockedUntil` ont été
-- ajoutées au fichier SQL, donc au schéma Prisma, mais la base, elle, ne les
-- avait jamais reçues — Prisma ne rejoue pas une migration déjà appliquée.
--
-- Conséquence réelle : le bail d'exécution unique (`MonitoringService.claimLease`)
-- échouait sur « column "instance" does not exist », le worker KYC ne
-- prenait jamais son tour, et le cycle de purge ne tournait pas. L'erreur
-- n'apparaissait que dans une ligne de journal — exactement le genre de
-- panne silencieuse que la supervision doit remonter.
--
-- Une migration appliquée ne se réécrit jamais : on corrige par une nouvelle
-- migration, additive et sans risque pour les données existantes.
-- ============================================================================

ALTER TABLE "WorkerHeartbeat" ADD COLUMN "instance" TEXT;
ALTER TABLE "WorkerHeartbeat" ADD COLUMN "lockedUntil" TIMESTAMP(3);

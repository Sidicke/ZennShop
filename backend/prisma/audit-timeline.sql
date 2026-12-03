-- Chronologie de l'audit — « qui a fait quoi, quand ».
-- =========================================================================
-- Un journal sans dates ne prouve rien : l'administration doit pouvoir
-- remonter le temps. Ce script étale la vie de la plateforme sur plusieurs
-- semaines :
--
--   - les boutiques ne mettent pas tous leurs produits en ligne le même jour ;
--   - les modifications vendors suivent la mise en ligne du produit (le
--     vendeur renseigne ses attributs, corrige un prix, ajuste un stock) ;
--   - les décisions d'administration s'intercalent dans le flux.
--
-- Le décalage est déterministe (dérivé de l'identifiant) : deux exécutions
-- produisent la même chronologie. Le script est idempotent : les décisions
-- générées (marqueur `_seed`) sont remplacées à chaque exécution.
--
-- Chaque instruction est séparée par la ligne « -- @statement ».

-- @statement
UPDATE "Product" p
SET "createdAt" = now() - interval '45 days'
  + (abs(('x' || substr(md5(p.id), 1, 8))::bit(32)::bigint) % 3888000000::bigint)
    * interval '1 millisecond';

-- @statement
UPDATE "ProductChangeLog" l
SET "createdAt" = p."createdAt"
      + (abs(('x' || substr(md5(l.id), 1, 8))::bit(32)::bigint)
        % LEAST(
            1209600000::bigint,
            GREATEST((extract(epoch from (now() - p."createdAt")) * 1000)::bigint, 1)
          )) * interval '1 millisecond',
    "actorId" = CASE WHEN l.field LIKE 'attr:%' THEN b."ownerId" ELSE l."actorId" END,
    "actorRole" = CASE WHEN l.field LIKE 'attr:%' THEN 'VENDEUR' ELSE l."actorRole" END,
    "source" = CASE WHEN l.field LIKE 'attr:%' THEN 'seller' ELSE l."source" END
FROM "Product" p
JOIN "Boutique" b ON b.id = p."boutiqueId"
WHERE p.id = l."productId";

-- @statement
DELETE FROM "AdminLog" WHERE "details"->>'_seed' = 'audit-timeline';

-- @statement
INSERT INTO "AdminLog"
  ("id", "adminId", "action", "targetType", "targetId", "targetLabel", "details", "createdAt")
SELECT
  md5(random()::text || g::text || clock_timestamp()::text),
  (SELECT u.id FROM "User" u WHERE u.role = 'ADMIN' ORDER BY u."createdAt" ASC LIMIT 1),
  t.action,
  t."targetType",
  t."targetId",
  t."targetLabel",
  jsonb_build_object('_seed', 'audit-timeline', 'comment', t.comment),
  now() - (random() * interval '30 days')
FROM generate_series(0, 17) g
JOIN LATERAL (SELECT id, name FROM "Boutique" ORDER BY md5(id) LIMIT 1 OFFSET (g % 12)) b ON TRUE
JOIN LATERAL (SELECT id, name FROM "Product" ORDER BY md5(id) LIMIT 1 OFFSET (g % 12)) p ON TRUE
JOIN LATERAL (SELECT id, reference FROM "Order" ORDER BY md5(id) LIMIT 1 OFFSET (g % 12)) o ON TRUE
JOIN LATERAL (SELECT id, name FROM "User" WHERE role = 'VENDEUR' ORDER BY md5(id) LIMIT 1 OFFSET (g % 12)) u ON TRUE
JOIN LATERAL (
  SELECT * FROM (VALUES
    ('BOUTIQUE_APPROVED', 'Boutique'::text, b.id::text, b.name::text,
      'Pièces justificatives conformes, boutique visible au catalogue.'::text),
    ('KYC_VALIDATED', 'Boutique', b.id, b.name,
      'Pièce d’identité vérifiée, dossier KYC validé.'),
    ('PRODUCT_REMOVED', 'Product', p.id, p.name,
      'Produit signalé en doublon de référence.'),
    ('ORDER_CANCELLED', 'Order', o.id, o.reference,
      'Litige ouvert par le client, commande annulée.'),
    ('REFUND_APPROVED', 'Order', o.id, o.reference,
      'Remboursement accordé après litige.'),
    ('USER_SUSPENDED', 'User', u.id, u.name,
      'Signalements répétés sur les fiches produit.'),
    ('WITHDRAWAL_APPROVED', 'WithdrawalRequest', 'withdrawal-' || (1000 + g), 'Retrait #' || (1000 + g),
      'Retrait validé, virement lancé.'),
    ('REPORT_RESOLVED', 'Report', 'report-' || (2000 + g), 'Signalement #' || (2000 + g),
      'Avertissement envoyé au vendeur.'),
    ('SETTINGS_UPDATED', 'PlatformSettings', 'global', 'Paramètres de la plateforme',
      'Commission et maintenance ajustées.')
  ) AS v(action, "targetType", "targetId", "targetLabel", comment)
  WHERE v.action = (ARRAY[
    'BOUTIQUE_APPROVED', 'KYC_VALIDATED', 'PRODUCT_REMOVED', 'ORDER_CANCELLED',
    'REFUND_APPROVED', 'USER_SUSPENDED', 'WITHDRAWAL_APPROVED', 'REPORT_RESOLVED',
    'SETTINGS_UPDATED'
  ])[1 + (g % 9)]
) t ON TRUE
ORDER BY g;

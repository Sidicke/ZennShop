# ZennShop — Guide de Déploiement & Maintenance (Production)

Ce dossier (`Production`) contient **exclusivement** les fichiers nécessaires pour construire, migrer, démarrer et maintenir ZennShop en production.  
La source de vérité complète du projet demeure `~/Projet/Developpement`.

---

## 1. Architecture & Services

- **Backend API & Workers (`backend/`)** : NestJS 11 + Prisma 6 + PostgreSQL 16 (port `3000`, préfixe `/api/v1`, WebSocket Socket.IO, workers embarqués `EmailOutboxWorker`, `SettlementWorker`, `KycRetentionWorker`).
- **Frontend (`frontend/`)** : Next.js 16 App Router (port `3001`, SSR/SSG, incluant les 16 pages juridiques `/legal/*`, vérification publique des reçus `/verification-recu/[token]`, espaces client, vendeur et admin).
- **Stockage médias & KYC** : Cloudflare R2 avec deux buckets strictement séparés (`R2_PUBLIC_BUCKET` et `R2_PRIVATE_BUCKET`).
- **Paiements** : PayDunya Checkout + IPN signé SHA-512 (fail-closed).

---

## 2. Prérequis

- Node.js `>= 20` (recommandé `22 LTS`) et `npm` **ou** Docker Engine + Docker Compose v2.
- PostgreSQL 16 managé (ou conteneur dédié) avec sauvegardes automatisées.
- Reverse proxy HTTPS (Nginx / Caddy / Cloudflare / Railway) terminant TLS devant `:3000` et `:3001`.

---

## 3. Configuration des variables d'environnement (sans committer de secrets)

### Backend (`backend/.env`)
Copier `backend/.env.example` vers `backend/.env` et renseigner des valeurs de production fortes :

- `NODE_ENV=production`
- `DATABASE_URL` : chaîne PostgreSQL sécurisée (`sslmode=require` recommandé en production)
- `JWT_ACCESS_SECRET` et `JWT_REFRESH_SECRET` : 2 clés aléatoires distinctes (`openssl rand -hex 32`)
- `MESSAGING_ENCRYPTION_KEY` : clé AES-256-GCM (`openssl rand -hex 32`) — **obligatoire** au démarrage
- `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=strict`
- `CORS_ORIGINS=https://zennshop.com` et `FRONTEND_URL=https://zennshop.com`
- `STORAGE_PROVIDER=r2` + identifiants R2 à droits minimaux (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`, `R2_PUBLIC_BASE_URL`)
- `PAYDUNYA_ENVIRONMENT=live` (ou `sandbox` en préproduction) + `PAYDUNYA_MASTER_KEY`, `PAYDUNYA_PUBLIC_KEY`, `PAYDUNYA_PRIVATE_KEY`, `PAYDUNYA_TOKEN`, `PAYDUNYA_CALLBACK_URL`, `PAYDUNYA_CANCEL_URL`, `PAYDUNYA_IPN_URL`
- E-mails transactionnels : `MAIL_MODE=auto` + identifiants SMTP ou `RESEND_API_KEY`, avec enregistrements DNS SPF, DKIM et DMARC vérifiés.

### Frontend (`frontend/.env.local` ou variables de build)
Copier `frontend/.env.example` et renseigner :
- `NEXT_PUBLIC_API_URL=https://api.zennshop.com/api/v1`
- `NEXT_PUBLIC_WS_URL=https://api.zennshop.com`
- `NEXT_PUBLIC_SITE_URL=https://zennshop.com`
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID` / `NEXT_PUBLIC_FACEBOOK_APP_ID` (si activés)

---

## 4. Déploiement natif (Node.js)

```bash
# 1. Backend : installation, génération Prisma, migrations et build
cd backend
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build

# 2. Frontend : installation et build production
cd ../frontend
npm ci
npm run build

# 3. Démarrage contrôlé (applique migrate deploy + démarre API et Frontend)
cd ..
./scripts/start-production.sh
```

> **Ne jamais exécuter `prisma db push --accept-data-loss` ni `prisma/seed.ts` en production.**  
> Les scripts de seed de démonstration sont volontairement exclus du dossier `Production`.

> **Une migration déjà appliquée ne se réécrit jamais.** Prisma ne rejoue pas une
> migration présente dans `_prisma_migrations` : si son fichier SQL est modifié
> après coup, la base ne recevra pas le changement et l'application partira sur
> une colonne inexistante. Toute correction passe par **une nouvelle migration**.
>
> Après `migrate deploy`, vérifier que le schéma et la base sont d'accord :
> ```bash
> cd backend && npx prisma migrate diff \
>   --from-schema-datasource prisma/schema.prisma \
>   --to-schema-datamodel prisma/schema.prisma --exit-code
> # attend : « No difference detected. »
> ```
> Une dérive ici est un bug de déploiement : l'application peut démarrer et
> échouer plus tard, sur une requête précise, sans que rien ne le dise.

---

## 5. Déploiement Docker Compose

```bash
# Configurer backend/.env et exporter POSTGRES_USER / POSTGRES_PASSWORD / NEXT_PUBLIC_*
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d postgres
docker compose -f docker-compose.prod.yml run --rm backend npx prisma migrate deploy
docker compose -f docker-compose.prod.yml up -d backend frontend
```

### Reverse proxy (nginx) — obligatoire

Les deux services n'écoutent que sur la boucle locale (`127.0.0.1:3000` et
`127.0.0.1:3001`) : **seul nginx est exposé sur l'Internet**. Un modèle prêt
à l'emploi est fourni : `deploy/nginx/zennshop.conf`.

```bash
cp deploy/nginx/zennshop.conf /etc/nginx/sites-available/zennshop
ln -s /etc/nginx/sites-available/zennshop /etc/nginx/sites-enabled/
certbot --nginx -d zennshop.com -d api.zennshop.com
nginx -t && systemctl reload nginx
```

Topologie retenue :

| Domaine | Service | Rôle |
|---|---|---|
| `zennshop.com` | `127.0.0.1:3001` (Next.js) | vitrine, espaces client/vendeur/admin |
| `api.zennshop.com` | `127.0.0.1:3000` (NestJS) | API REST + WebSocket Socket.IO |

Le fichier fourni couvre : terminaison TLS, HSTS, compression, limite de débit
sur `/api/v1/auth/login`, **montée en WebSocket** de `/socket.io/` (sans elle
la messagerie temps réel ne s'ouvre jamais), taille des uploads (12 Mo, pour
les pièces KYC) et remontée de l'IP réelle (`X-Forwarded-For`, indispensable
car le rate limiting de l'API est par IP).

> **Le relais `/api/v1` n'existe qu'en développement.** En production, le
> navigateur appelle `https://api.zennshop.com/api/v1` directement, et le CORS
> de l'API autorise l'origine `https://zennshop.com` (`CORS_ORIGINS`). Le
> trafic API ne transite donc pas par le serveur Next : un incident du
> frontend n'interdit pas de vendre.

---

## 6. Vérifications post-déploiement (Health Checks)

- Liveness API : `GET /api/v1/health` → `200 { "status": "ok" }`
- Readiness API + PostgreSQL : `GET /api/v1/health/ready` → `200 { "status": "ready", "db": "up" }`
- Catalogue juridique API : `GET /api/v1/legal/documents` → `200` (16 documents publics)
- Frontend : `GET /`, `GET /legal`, `GET /legal/cgv`, `GET /legal/mentions-legales` → `200`
- Sécurité : vérifier que Swagger (`/api/docs`) est désactivé (`404`) en `NODE_ENV=production` et que les en-têtes `CSP`, `HSTS`, `X-Frame-Options` sont présents.

---

## 7. Mise à jour depuis `Developpement`

Depuis `~/Projet/Developpement` :

```bash
# Aperçu sans modification
./scripts/sync-production.sh --dry-run

# Synchronisation contrôlée
./scripts/sync-production.sh
```

## 8. Maintenance

- **Migration médias Base64 → Cloudflare R2** : `cd backend && npx ts-node src/storage/migrate-base64-to-r2.ts --dry-run` puis exécution réelle avec `--checkpoint`.
- **Sauvegardes PostgreSQL** : planifier des `pg_dump` chiffrés quotidiens avant toute montée de version `prisma migrate deploy`.
- **Documents juridiques** : avant ouverture publique commerciale, compléter les champs `[À COMPLÉTER]` (dénomination, RCCM, IFU, siège, hébergeur, APDP, e-MECeF) dans `Developpement/frontend/src/lib/legal/documents.ts`, puis resynchroniser `Production`.

# Gouvernance des métadonnées — ZennShop

> Ce document est le vocabulaire commun de l'équipe. Il ne décrit pas une
> fonctionnalité d'écran : il explique **qui décide quoi** sur les données de
> la plateforme, et où chaque information se trouve.

La référence reste le document « Gouvernance des métadonnées d'une plateforme
marketplace » : quatre types de métadonnées, quatre responsabilités
différentes.

---

## 1. Le principe

ZennShop est un **marché de boutiques**, pas une boutique. Chaque boutique
organise ses produits et ses catégories comme elle l'entend. La plateforme
n'impose donc **aucune taxonomie**.

Ce que la plateforme fait, en revanche, c'est décrire **quelles informations
gouvernées elle attend** sur les fiches produits : une composition pour un
tissu, une mémoire et un écran pour un téléphone, un grammage et un prix au
kilimètre pour un tissu wax. Ce sont les **attributs**, décrits une seule fois
dans le registre, puis appliqués par la plateforme aux catégories de chaque
boutique.

Trois conséquences :

1. Une catégorie appartient à sa boutique. Le marketplace regroupe les
   boutiques par slug de catégorie — c'est ce regroupement qui fait
   apparaître un univers dans le catalogue global, sans arborescence imposée.
2. Un attribut hors schéma est **refusé** par le serveur (HTTP 400). Les
   informations libres du vendeur passent par `extraMetadata`, qui n'est ni
   gouverné ni filtrable.
3. Chaque modification d'une fiche est **tracée** : qui, quoi, quand, ancienne
   valeur → nouvelle valeur.

---

## 2. Les types de métadonnées et où ils vivent

| Type | Ce qu'il répond | Où ça vit chez ZennShop |
|---|---|---|
| **Techniques** | Comment les données sont structurées ? | Le schéma Prisma + migrations versionnées. Le catalogue système est produit par la base : notre travail est de le garder propre et documenté — pas de l'afficher à l'écran. |
| **De processus** | Comment les données sont-elles traitées, et le traitement a-t-il abouti ? | Table `ProcessEvent` + écran **Suivi des traitements** (`/admin/suivi`). |
| **D'usage** | Qui est venu, et qu'est-ce qu'il a fait ? | Table `TrafficEvent` + section **Trafic mesuré** (`/admin/analytics`). |
| **D'entreprise (métier)** | Que signifient les données ? | Registre d'attributs, schémas par catégorie de boutique, journal des modifications. |
| **SEO** | Comment les moteurs et les réseaux sociaux comprennent-ils nos pages ? | `frontend/src/lib/seo`, balisage JSON-LD, Open Graph, canonical, sitemaps. |

---

## 3. Qui fait quoi

| Acteur | Responsabilité |
|---|---|
| **L'équipe plateforme** | Définit le vocabulaire des attributs (registre) et décrit, pour chaque catégorie de boutique, ce qu'elle attend comme information gouvernée. |
| **La boutique** | Organise ses catégories, ses produits et ses fiches. Elle remplit les champs que la plateforme attend pour ses catégories ; elle ne peut pas en inventer d'autres. |
| **L'administration** | Supervise : voit les écarts de qualité, les modifications des vendeurs, les traitements en échec. |
| **La base de données** | Produit seule les métadonnées techniques. |

---

## 4. Où regarder dans l'application

| Écran | Ce qu'on y fait |
|---|---|
| `/admin/stores/:id` — « Catégories & qualité des fiches » | Définir le schéma d'attributs attendu pour les catégories d'une boutique, et voir l'écart entre l'attendu et le réellement renseigné. |
| `/admin/settings` — « Attributs » | Le registre : créer un attribut, son type, ses valeurs possibles, ses options de recherche. |
| `/admin/activite` — « Journal d'activité » | Le flux unifié : décisions de l'administration, modifications des vendeurs sur leurs fiches, traitements en échec. |
| `/admin/suivi` — « Suivi des traitements » | Ce qui s'est passé : commandes, encaissements, envois, publications — durées et erreurs. |
| `/admin/analytics` — « Trafic mesuré » | Qui est venu, et qu'est-ce qu'il a fait : visiteurs, sessions, pages vues, conversion vers acheteurs. |
| `/admin/metadata/dictionary/markdown` | Le dictionnaire de données **généré** (voir plus bas). |

Côté vendeur, le formulaire produit affiche automatiquement les champs du
schéma de la catégorie choisie. Côté vitrine, la fiche technique publique
affiche les valeurs renseignées et alimente la recherche à facettes.

### Captures de référence

| Écran | Capture |
|---|---|
| Suivi des traitements | [`captures/admin-suivi.png`](./captures/admin-suivi.png) |
| Journal d'activité (flux unifié) | [`captures/admin-activite.png`](./captures/admin-activite.png) |
| Détail boutique — catégories & qualité des fiches | [`captures/admin-boutique-categories.png`](./captures/admin-boutique-categories.png) |
| Paramètres — registre des attributs | [`captures/admin-attributs.png`](./captures/admin-attributs.png) |
| Analytiques — page complète | [`captures/admin-analytiques.png`](./captures/admin-analytiques.png) |
| Analytiques — trafic mesuré (graphique) | [`captures/admin-trafic.png`](./captures/admin-trafic.png) |
| Analytiques — graphique en plein écran | [`captures/admin-trafic-plein-ecran.png`](./captures/admin-trafic-plein-ecran.png) |

---

## 5. Le trafic mesuré

Le trafic n'est **pas** déduit des commandes. Un « visiteurs » calculé à
partir des ventes ne dit rien du marché qui n'a pas converti : il faut
mesurer la vitrine.

**Ce qui est mesuré.** Chaque affichage de page du parcours public
(accueil, marketplace, univers, fiche produit, boutique, recherche, panier)
produit une ligne `TrafficEvent` : chemin, visiteur anonyme, session,
référent, appareil, temps passé. Le serveur rattache la visite à sa boutique,
son produit ou son univers. Le beacon ne peut jamais faire échouer la page :
`TrafficService.record()` n'échoue jamais.

**Trois notions, jamais confondues.**

| Notion | Définition |
|---|---|
| **Visiteur** | Un identifiant local anonyme (`localStorage`), stable d'une visite à l'autre. |
| **Session** | Une navigation continue ; 30 minutes d'inactivité ouvrent une nouvelle session. |
| **Acheteur** | Quelqu'un qui a commandé (`Order`), compté une fois par numéro de téléphone. |

**La conversion** se mesure session par session : `Order.sessionId` porte la
session qui a produit la commande. Une commande passée en direct (WhatsApp,
téléphone) n'a pas de session — c'est normal, et c'est pour cela que le taux
de conversion et le nombre d'acheteurs uniques ne sont pas le même chiffre.

**Ce qui n'est jamais collecté.** Aucune IP, aucun cookie tiers, aucune
donnée personnelle : le beacon envoie un identifiant opaque et le chemin
demandé. Le référent est réduit à son hôte.

**Où le lire.** `/admin/analytics` → « Trafic mesuré » (plateforme), et
`GET /admin/traffic/boutique/:id` pour une boutique. Le journal brut n'est
pas affiché ligne à ligne : c'est un indicateur, pas un log.

**Comment vérifier que l'écran lit bien la base.** Les chiffres de l'écran
sont produits par des requêtes SQL, pas par du HTML figé. La preuve se fait en
deux temps :

```bash
# 1. ce que l'API renvoie (session admin requise)
GET /api/v1/admin/traffic/summary?days=30

# 2. la même agrégation, en SQL direct
docker exec -i zennshop-postgres psql -U postgres -d zennshop -c "
  SELECT COUNT(*)::int AS pageViews,
         COUNT(DISTINCT \"visitorId\")::int AS uniqueVisitors,
         COUNT(DISTINCT \"sessionId\")::int AS sessions
  FROM \"TrafficEvent\"
  WHERE \"createdAt\" >= NOW() - INTERVAL '30 days';"
```

Les deux réponses concordent au chiffre près (mesure du 2 décembre 2026 :
8 174 pages vues, 2 368 visiteurs uniques, 2 681 sessions, 92 sessions
converties, 77 acheteurs). Un écran qui afficherait une valeur différente de
la base serait un bug, pas une approximation.

---

## 6. Le dictionnaire de données

Ce n'est **pas** un écran d'administration : c'est un document d'équipe, pour
que chacun parle le même langage (`status`, `type`, `slug`…). Il est
**généré** depuis le code — le schéma Prisma (DMMF) et le registre des
métadonnées — il ne peut donc pas devenir faux.

- Fichier à jour : [`docs/dictionnaire-de-donnees.md`](./dictionnaire-de-donnees.md)
- Régénération : `GET /api/v1/admin/metadata/dictionary/markdown` (admin), ou
  `npx prisma migrate deploy && npm run start:dev` puis la requête ci-dessus
  enregistrée dans le fichier.

---

## 7. Voir un graphique en grand

Un graphique affiché dans une carte est par nature contraint : il doit tenir
dans une colonne. Sur les écrans denses — Analytiques en premier — cela
signifie des barres écrasées et des courbes illisibles.

Chaque graphique porte donc un bouton d'agrandissement (coin de l'en-tête) qui
ouvre une **vue plein écran** :

- la vue est montée dans un portail (`document.body`), jamais dans la carte :
  elle n'est donc pas tronquée par les transformations CSS des cartes ;
- elle se ferme par le bouton « Fermer » ou par la touche **Échap** ;
- le scroll de la page est bloqué tant qu'elle est ouverte ;
- le graphique **élargit son cadre** en plein écran (1440 × 700 au lieu de
  720 × 220) au lieu d'être étiré : les barres restent fines, la courbe reste
  lisible, et il n'y a plus de bandes vides autour du tracé.

Couverture : trafic mesuré, croissance, funnel vendeur, performance par
catégorie, tendances, classements, revenus récurrents, volume de commandes,
chiffre d'affaires vendeur, activité par jour, revenus par boutique.

> Ce n'est pas un écran de plus : c'est le même graphique, à l'échelle de
> l'écran. Rien n'est dupliqué dans les données.

---

## 8. Règles de conception à respecter

1. **Ne jamais créer une catégorie au niveau plateforme.** Les catégories
   appartiennent aux boutiques. Si une recherche transverse est nécessaire,
   elle se fait sur les attributs, pas sur une taxonomie imposée.
2. **Un attribut décrit une information, pas un affichage.** La clé est
   stable et technique (`couleur`), le libellé est lisible (« Couleur »).
3. **Une valeur invalide est refusée, pas corrigée en silence.** Le serveur
   valide type, valeurs possibles et obligations ; il répond 400 avec un
   message explicite.
4. **Toute écriture sur une fiche laisse une trace.** Le journal est écrit
   dans la **même transaction** que l'écriture : pas de modification non
   tracée.
5. **Un traitement qui échoue laisse une trace d'échec**, avec son erreur et
   sa durée. C'est ce qui rend le diagnostic possible en minutes.
6. **Une mesure ne doit jamais casser l'usage.** Le beacon de trafic et
   l'enregistrement d'un traitement n'échouent jamais : une erreur de
   mesure ne doit pas casser la page affichée au client.
7. **Un graphique doit se lire dans son cadre.** Si le contenu déborde ou
   s'écrase, on agrandit le cadre en plein écran — on ne rogne pas la donnée
   et on ne déforme pas le tracé.
8. **Un écran ne doit pas rester cassé après une panne passagère.** Le backend
   Nest recompile après chaque modification de code : pendant 40 s à 1 min 30
   l'API refuse les connexions. Tous les écrans admin détectent cette panne
   réseau (et elle seule — une erreur métier ne se réessaie pas) et
   réessaient automatiquement, à intervalle croissant (5, 10, 20, 30, 45 puis
   60 s), en affichant le compte à rebours. La chaîne couvre ~5 minutes :
   l'écran se répare seul dès que le service répond, sans action de
   l'utilisateur.
9. **Le navigateur ne doit jamais deviner l'hôte du backend.** Il appelle
   l'origine de la page ; c'est le serveur Next qui relaie `/api/v1` vers
   l'API. Un `localhost` navigateur désigne l'appareil du visiteur, pas le
   serveur : c'est l'origine du « serveur injoignable » le plus fréquent.

> Vérifié en conditions réelles : backend Nest arrêté puis relancé pendant que
> la page `/admin/suivi` était ouverte. La page a affiché l'erreur avec son
> compte à rebours, a continué de réessayer toute seule, et s'est réparée
> **129 s après le début du test** — soit l'instant exact où l'API a de nouveau
> répondu, sans aucun clic de l'utilisateur.

**Pourquoi la panne arrive, et comment elle ne doit pas vous bloquer.**
- Le backend Nest recompile après chaque modification de code : le service
  refuse les connexions pendant la compilation. C'est normal, ce n'est pas une
  panne.
- Une coupure de l'API est journalisée en `console.warn`, **jamais en
  `console.error`** : en développement, `console.error` ouvre l'overlay Next.js
  par-dessus la page et masquerait le message et le compte à rebours.
- Le message d'erreur cite l'hôte de l'API : c'est lui qui distingue « backend
  arrêté » de « le navigateur appelle la mauvaise machine ».
- Le backend de développement est lancé avec un heap plafonné à 1 Go
  (`--max-old-space-size=1024`) : sur une machine de 8 Go, il récupère la
  mémoire au lieu d'être tué par l'OS (« Zone Allocation failed »).
- **Une seule instance de backend doit tourner.** Les instances laissées en
  route par des redémarrages successifs se cumulent, saturent la mémoire et
  finissent par tuer l'API en cours d'utilisation.

**Ouvrir le site depuis un autre appareil (téléphone, tablette, autre poste).**
Le serveur Next.js annonce deux adresses : `http://localhost:3001` et
`http://192.168.x.x:3001`. Le piège classique : `localhost` désigne
l'appareil du visiteur, pas le serveur. Un navigateur qui appelle
`http://localhost:3000` interroge sa propre machine et n'atteint jamais
l'API — d'où le message « serveur injoignable » alors que l'API répond
parfaitement.

La parade est un **relais** : le navigateur n'appelle que l'origine de la
page, et le serveur Next relaie `/api/v1` vers le backend
(`next.config.ts` → `rewrites`). L'hôte du backend n'a donc plus à être
deviné par le client, et l'écran fonctionne en localhost, en adresse réseau
et derrière un tunnel, sans configuration.

Trois verrous doivent rester levés, sinon la page se charge mais reste
inerte :

1. **Le relais doit exister.** `next.config.ts` → `rewrites()`
   (`/api/v1/:path*` → cible de l'API). Côté client, `lib/api/config.ts`
   utilise le chemin relatif `/api/v1` ; `lib/api/http.ts` essaie les
   autres bases candidates (hôte de la page, URL configurée, localhost) si
   le relais ne répond pas, et mémorise celle qui répond. Un relais absent
   répond 404 en HTML : il est détecté et l'appel passe à la base suivante.
2. **Le CORS du backend doit accepter l'origine.** En développement,
   les origines privées sur le port 3001 sont acceptées ; en production, seule
   la liste `CORS_ORIGINS` l'est.
3. **La CSP du frontend doit autoriser l'API sur l'hôte réseau.**
   `connect-src` liste les adresses IP locales détectées au démarrage —
   Chrome n'accepte pas les jokers d'octets (`http://192.168.*.*:3000`).

**`allowedDevOrigins` : la page peut s'afficher sans jamais s'hydrater.**
Next.js bloque en développement les ressources servies depuis une origine
qu'il ne connaît pas — y compris le JS. La page s'affiche alors (rendue
côté serveur) mais **ne s'hydrate pas** : aucune requête API ne part, aucun
bouton ne répond, et l'erreur affichée est trompeuse. `next.config.ts`
autorise donc le loopback, les adresses LAN de la machine et les plages
privées (`192.168.*.*`, `10.*.*.*`, `172.*.*.*`, `*.local`).

> Vérifié sur trois topologies réelles (localhost, adresse réseau, tunnel
> local simulant un visiteur distant) : connexion, cookie de refresh,
> page Suivi chargée et **toutes** les requêtes API sur l'origine de la
> page — aucune requête vers un hôte deviné.

**Limite connue :** la messagerie temps réel (WebSocket Socket.IO) reste
branchée sur l'hôte direct de l'API. Derrière un tunnel qui ne supporte pas
la montée en WebSocket, elle n'établit pas la connexion temps réel — mais
l'envoi et l'historique des messages continuent de fonctionner par l'API REST,
qui passe, elle, par le relais.

---

## 9. Glossaire

| Terme | Définition |
|---|---|
| **Attribut** | Information gouvernée décrite une fois (clé, type, valeurs possibles). |
| **Registre** | Le catalogue des attributs de la plateforme. |
| **Schéma de catégorie** | Les attributs qu'une catégorie de boutique attend, et lesquels sont obligatoires. |
| **Fiche technique** | Les valeurs renseignées sur un produit, affichées publiquement. |
| **Métadonnées libres** | Ce que le vendeur saisit hors attributs déclarés (`extraMetadata`) : ni gouverné, ni filtrable. |
| **Traitement** | Un flux exécuté par la plateforme (commande, encaissement, envoi, publication), tracé dans `ProcessEvent`. |
| **Visite** | Un affichage de page sur la vitrine, tracé dans `TrafficEvent`. |
| **Session** | Une navigation continue ; 30 minutes d'inactivité ouvrent une nouvelle session. |
| **Visiteur** | Un identifiant local anonyme, stable d'une visite à l'autre. |
| **Acheteur** | Quelqu'un qui a commandé — compté une fois par numéro de téléphone. |
| **Univers de catalogue** | Le regroupement des boutiques par slug de catégorie dans le marketplace global. |

---

## 10. Supervision de la plateforme

Le suivi (§ Suivi des traitements) dit **ce qui a été fait**. La supervision
dit **ce qui est en train de se passer, et ce qui ne se passe plus**.

### Ce qui est enregistré

| Source | Ce qu'elle capte | Table |
|---|---|---|
| Filtre global d'exceptions | Toute erreur **serveur** non gérée (5xx) : route, message, pile | `ErrorReport` |
| `window.onerror` + promesses rejetées | Toute erreur **navigateur** : page, message, pile | `ErrorReport` |
| Les workers (e-mails, règlement des ventes, rétention KYC) | Un battement de cœur par cycle | `WorkerHeartbeat` |

**Les occurrences sont regroupées par signature.** La signature est calculée
côté serveur (route + message normalisé : les identifiants et les numéros
deviennent `#`), jamais acceptée du client. Dix mille occurrences de la même
erreur produisent **une** ligne, avec un compteur — pas dix mille lignes.

Une erreur n'est plus « à traiter » que lorsqu'elle a été **marquée comme
traitée** : la liste de travail est celle qui n'est pas vide.

### Le bail des workers

`WorkerHeartbeat` porte deux colonnes de plus que le simple battement :

| Colonne | Rôle |
|---|---|
| `instance` | L'instance qui tourne (PID + suffixe) : on sait *qui* traite. |
| `lockedUntil` | Fin du bail : tant qu'il n'est pas expiré, une autre instance ne prend pas le relais. |

Le bail sert au **worker de rétention KYC**, qui n'avait jusqu'ici qu'un
verrou en mémoire (`this.running`) : en multi-instance, plusieurs API
appliquaient la purge en même temps. Le bail est un verrou **à expiration** :
une instance morte ne bloque jamais le traitement — au pire, le bail attend
d'expirer. Les deux autres workers (e-mails, règlement des ventes) n'en ont
pas besoin : ils prennent leurs lignes par transition atomique en base.

### Les règles

10. **Une erreur non gérée doit être visible hors de la machine.** Journalisée
    dans la console d'un conteneur, elle n'existe pour personne : ni l'équipe,
    ni le suivi, ni le rapport de crash.
11. **Un traitement qui ne tourne plus doit le dire.** Les workers vivent dans
    le processus de l'API : l'API peut répondre 200 alors qu'un worker est
    bloqué depuis une heure. Le battement de cœur est la preuve de vie.
12. **Le signalement ne doit jamais casser la page.** Une erreur navigateur est
    envoyée en arrière-plan, sans promesse, et son échec est silencieux. Le
    signalement d'une erreur n'est jamais lui-même signalé.
13. **Une erreur n'est traitée que lorsqu'elle est close.** Pas de statut
    implicite, pas de « ça doit aller maintenant » : quelqu'un la marque.
14. **Une panne silencieuse est une panne.** Un bail illisible (base
    injoignable, colonne absente) est journalisé en **ERREUR**, pas en
    avertissement : c'est la différence entre « une autre instance traite » et
    « plus personne ne traite ».

> Vérifié en conditions réelles : une erreur JavaScript déclenchée dans le
> navigateur (`/admin/suivi`) est remontée par `POST /api/v1/monitoring/errors`
> (201), regroupée, et affichée dans l'écran « Santé de la plateforme » avec
> son compteur d'occurrences — sans jamais perturber la page.

### L'écran « Santé de la plateforme » (`/admin/sante`)

Il ne montre pas des métadonnées : il répond à trois questions
d'exploitation.

- **« Est-ce que ça marche ? »** — erreurs sur 24 h et 7 j, erreurs non
  traitées, workers vivants ou bloqués, latence de la base de données, durée
  de fonctionnement du service.
- **« Qu'est-ce qui attend une action ? »** — e-mails à envoyer, en échec,
  abandonnés ; commandes non payées ; retraits à payer ; KYC à traiter ;
  litiges ouverts. Une file qui grossit est une action qui n'a pas eu lieu.
- **« Qu'est-ce qui a cassé ? »** — les erreurs signalées, regroupées, avec
  leur compteur d'occurrences et un bouton « Marquer traitée ».

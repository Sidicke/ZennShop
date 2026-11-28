/**
 * Centre juridique ZennShop — Source unique front-end des documents publics (préproduction).
 *
 * Règle de gouvernance stricte :
 * - Contient EXCLUSIVEMENT les documents destinés au public (11 documents issus du dossier
 *   de référence "docs/ZennShop _ Documents juridiques/" + 5 notices de préproduction
 *   factuelles pour Mentions légales, CGU, Confidentialité, Cookies et KYC).
 * - AUCUN document interne de gouvernance ou de gestion des risques (Accord entre fondateurs,
 *   Feuille de décisions, NDA collaborateurs, Registre préparatoire interne) n'est inclus ici.
 * - Aucune donnée légale d'entreprise (RCCM, IFU, siège, agrément) n'est inventée :
 *   les éléments en attente restent explicitement marqués [À COMPLÉTER].
 */

export type LegalCategory = "core" | "buyers" | "sellers" | "compliance";

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

export interface LegalDocument {
  slug: string;
  title: string;
  shortTitle: string;
  category: LegalCategory;
  audience: string;
  summary: string;
  version: string;
  updatedAt: string;
  sourceType: "REFERENCE_DOCX" | "PREPRODUCTION_NOTICE";
  sourceReference: string;
  statusLabel: string;
  subtitle: string;
  preamble: string[];
  sections: LegalSection[];
  annexLines: string[];
  pendingItems: string[];
  relatedSlugs: string[];
}

export const LEGAL_CATEGORIES: Record<
  LegalCategory,
  { label: string; eyebrow: string; description: string }
> = {
  core: {
    label: "Socle & Mentions légales",
    eyebrow: "Identification & Usage",
    description:
      "Mentions légales de préproduction et règles générales d'utilisation de la plateforme ZennShop.",
  },
  buyers: {
    label: "Acheteurs, Commandes & Protection",
    eyebrow: "Parcours d'achat",
    description:
      "CGV, livraison, annulation, retours et remboursements, règlement de protection 48h et gestion des litiges.",
  },
  sellers: {
    label: "Vendeurs & Partenaires de livraison",
    eyebrow: "Espace professionnel",
    description:
      "Contrat d'adhésion vendeur, politique de commissions et retraits, charte produits et cadre partenaires livreurs/agences.",
  },
  compliance: {
    label: "Données personnelles, KYC, Cookies & Justificatifs",
    eyebrow: "Conformité & Traçabilité",
    description:
      "Confidentialité, vérification d'identité vendeur (KYC), gestion des cookies et règles sur les justificatifs numériques.",
  },
};

export const LEGAL_DOCUMENTS: LegalDocument[] = [
  {
    "slug": "mentions-legales",
    "title": "Mentions légales",
    "shortTitle": "Mentions légales",
    "category": "core",
    "audience": "Tout public",
    "summary": "Identification légale de l'éditeur de la plateforme ZennShop, hébergement, statut de préproduction et absence d'autorisation bancaire propre.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "PREPRODUCTION_NOTICE",
    "sourceReference": "Notice préparatoire de préproduction (aucun fichier Mentions légales définitif fourni dans le dossier juridique)",
    "statusLabel": "Préproduction — informations légales d'entreprise à compléter avant ouverture publique",
    "subtitle": "Notice préparatoire — aucune identité juridique définitive enregistrée",
    "preamble": [
      "La présente page rassemble les mentions d'identification requises avant toute exploitation commerciale publique de la plateforme ZennShop au Bénin. Les informations d'immatriculation et de représentation légale sont volontairement laissées en attente jusqu'à validation officielle par les fondateurs."
    ],
    "sections": [
      {
        "heading": "1. Éditeur de la plateforme",
        "paragraphs": [
          "Nom commercial de la plateforme : ZennShop.",
          "Dénomination sociale de l'exploitant : [DÉNOMINATION SOCIALE À COMPLÉTER].",
          "Forme juridique et capital social : [FORME JURIDIQUE ET CAPITAL À COMPLÉTER].",
          "Numéro d'immatriculation (RCCM) : [NUMÉRO RCCM À COMPLÉTER].",
          "Identifiant Fiscal Unique (IFU) : [NUMÉRO IFU À COMPLÉTER].",
          "Siège social : [ADRESSE PHYSIQUE COMPLÈTE AU BÉNIN À COMPLÉTER].",
          "Représentant légal / Directeur de publication : [NOM ET QUALITÉ À COMPLÉTER].",
          "Contact technique et support de préproduction : contact@zennshop.com (canal officiel définitif et numéro téléphonique : [À CONFIRMER])."
        ]
      },
      {
        "heading": "2. Nature du service et statut financier",
        "paragraphs": [
          "ZennShop est une plateforme numérique de mise en relation entre des vendeurs indépendants et des acheteurs, assortie d'outils de gestion de vitrine, de suivi de commandes et de coordination logistique.",
          "ZennShop n'est pas un établissement de crédit, ni une banque, ni un établissement de monnaie électronique. Le portefeuille affiché dans l'espace vendeur constitue exclusivement un outil de suivi comptable interne. Les paiements en ligne sont traités par un prestataire de paiement tiers intégré (PayDunya dans l'architecture technique actuelle, sous réserve des vérifications contractuelles et réglementaires définitives avant lancement)."
        ]
      },
      {
        "heading": "3. Hébergement et infrastructure technique",
        "paragraphs": [
          "Hébergeur applicatif et base de données : [RAISON SOCIALE, ADRESSE ET CONTACT DE L'HÉBERGEUR DE PRODUCTION À COMPLÉTER].",
          "Stockage objet des médias et justificatifs privés : architecture prévue sur Cloudflare R2 (buckets public et privé séparés — informations contractuelles définitives : [À CONFIRMER])."
        ]
      },
      {
        "heading": "4. Propriété intellectuelle",
        "paragraphs": [
          "La marque ZennShop, son logotype, ses interfaces, textes et éléments graphiques propres sont protégés par les règles applicables en matière de propriété intellectuelle. Les produits, marques et visuels publiés par les vendeurs demeurent sous leur responsabilité et propriété respectives."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Dénomination sociale exacte, forme juridique et capital de l'entité exploitante",
      "Numéros RCCM et IFU définitifs",
      "Adresse physique complète du siège social au Bénin",
      "Identité du représentant légal et du directeur de publication",
      "Coordonnées définitives de l'hébergeur de production et du support client"
    ],
    "relatedSlugs": [
      "cgu",
      "cgv",
      "confidentialite",
      "facturation-justificatifs"
    ]
  },
  {
    "slug": "cgu",
    "title": "Conditions Générales d'Utilisation (CGU)",
    "shortTitle": "CGU",
    "category": "core",
    "audience": "Tout utilisateur",
    "summary": "Notice de préproduction encadrant l'accès à la plateforme, la création de compte, la messagerie et l'articulation avec les politiques contractuelles existantes.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "PREPRODUCTION_NOTICE",
    "sourceReference": "Notice préparatoire de préproduction (le dossier juridique fourni ne contenait pas encore de fichier CGU autonome ; articulation basée sur les 11 documents fournis)",
    "statusLabel": "Préproduction — texte complet de CGU à rédiger et valider avant lancement",
    "subtitle": "Notice préparatoire — document de référence complet en attente de validation juridique",
    "preamble": [
      "Aucun document autonome intitulé « Conditions Générales d'Utilisation (CGU) » n'ayant encore été arrêté par les fondateurs dans le dossier juridique de référence, la présente notice de préproduction résume uniquement les règles d'usage effectives de la plateforme et renvoie vers les textes contractuels préparés."
    ],
    "sections": [
      {
        "heading": "1. Objet et articulation documentaire",
        "paragraphs": [
          "La plateforme ZennShop permet aux visiteurs de consulter les boutiques et produits, de passer commande (avec ou sans compte selon les options proposées), d'échanger avec les vendeurs et, pour les vendeurs vérifiés, d'exploiter une boutique en ligne.",
          "L'utilisation des services s'articule avec les Conditions Générales de Vente (CGV), le Contrat d'adhésion vendeur, le Règlement de protection des transactions (48h), la Charte des produits autorisés et interdits ainsi que les politiques de livraison, d'annulation, de retours/remboursements et de gestion des litiges."
        ]
      },
      {
        "heading": "2. Création de compte et sécurité des accès",
        "paragraphs": [
          "La création d'un compte client ou vendeur requiert une adresse e-mail vérifiée par code à usage unique (OTP) et un mot de passe robuste. L'utilisateur s'engage à fournir des informations exactes et à préserver la confidentialité de ses identifiants.",
          "L'acceptation explicite des conditions applicables est enregistrée avec la version du document et la date d'acceptation ; elle reste consultable dans l'espace compte après inscription."
        ]
      },
      {
        "heading": "3. Comportements interdits et modération",
        "paragraphs": [
          "Toute tentative de fraude, usurpation d'identité, fausse commande, faux justificatif, contournement des contrôles de sécurité ou atteinte aux droits d'autrui est interdite et peut entraîner une mesure conservatoire proportionnée conformément au Contrat vendeur et à la Charte des produits."
        ]
      },
      {
        "heading": "4. Droit applicable et validation",
        "paragraphs": [
          "La plateforme est conçue pour une activité exercée au Bénin, sous réserve des règles impératives applicables. Le texte définitif complet des CGU devra être validé juridiquement avant l'ouverture commerciale publique."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Rédaction et validation juridique d'un texte complet et définitif de CGU par les fondateurs",
      "Identification complète de l'exploitant légal dans l'article liminaire",
      "Définition définitive des conditions de suspension de compte acheteur et de disponibilité du service"
    ],
    "relatedSlugs": [
      "mentions-legales",
      "cgv",
      "contrat-vendeur",
      "confidentialite",
      "produits-interdits"
    ]
  },
  {
    "slug": "cgv",
    "title": "Conditions Générales de Vente (CGV)",
    "shortTitle": "CGV",
    "category": "buyers",
    "audience": "Acheteurs & Vendeurs",
    "summary": "Encadrement des commandes, prix en FCFA (XOF), paiement PayDunya, livraison, protection 48h, retours, remboursements et réclamations.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Conditions générales de vente.docx",
    "statusLabel": "Version de préproduction — à valider avant mise en production",
    "subtitle": "Dernière mise à jour : 23 novembre 2026",
    "preamble": [],
    "sections": [
      {
        "heading": "Article 1. Objet",
        "paragraphs": [
          "Les présentes conditions encadrent les commandes de produits proposées sur ZennShop par des vendeurs indépendants. Elles s'appliquent aux achats réalisés au moyen de la plateforme, sans préjudice des dispositions légales impératives applicables au Bénin."
        ]
      },
      {
        "heading": "Article 2. Identification des parties",
        "paragraphs": [
          "L'exploitant de ZennShop est : [DÉNOMINATION, FORME, ADRESSE, RCCM, IFU ET CONTACT À COMPLÉTER].",
          "Le vendeur de chaque produit doit être identifié sur sa fiche boutique ou avant la validation de la commande. La qualité de vendeur et la répartition des responsabilités entre le vendeur et la plateforme sont indiquées au client avant son engagement."
        ]
      },
      {
        "heading": "Article 3. Produits et disponibilité",
        "paragraphs": [
          "Le vendeur présente les caractéristiques essentielles, le prix, les éventuelles variantes et la disponibilité des produits. Les images sont illustratives dans la mesure où elles ne modifient pas les caractéristiques contractuelles annoncées. En cas d'indisponibilité après commande, le client est informé et une solution conforme à ses droits lui est proposée."
        ]
      },
      {
        "heading": "Article 4. Prix et frais",
        "paragraphs": [
          "Les prix sont exprimés en francs CFA (XOF). Les frais de livraison et autres frais obligatoires sont communiqués avant validation de la commande. Aucun supplément non annoncé ne peut être imposé au client. Les règles fiscales applicables à la vente doivent être respectées par les parties concernées."
        ]
      },
      {
        "heading": "Article 5. Commande",
        "paragraphs": [
          "Le client vérifie le contenu de son panier, le vendeur, l'adresse ou le point de remise, le prix total et les conditions de livraison avant confirmation. La commande reçoit une référence permettant son suivi. Un accusé de réception électronique est adressé lorsque les moyens de communication prévus sont opérationnels."
        ]
      },
      {
        "heading": "Article 6. Paiement",
        "paragraphs": [
          "Les moyens de paiement effectivement disponibles sont présentés au moment de la commande. Le parcours technique actuel prévoit PayDunya, sous réserve de configuration et de vérification avant lancement. Une commande ne doit être considérée comme payée qu'après confirmation fiable du prestataire de paiement. ZennShop ne garantit pas qu'un mode de paiement affiché en phase de test soit disponible en exploitation commerciale."
        ]
      },
      {
        "heading": "Article 7. Préparation et livraison",
        "paragraphs": [
          "Le vendeur prépare le produit conformément aux caractéristiques annoncées. Les modalités de livraison, les délais indicatifs ou contractuels, les frais et les responsabilités sont présentés avant confirmation. En cas de retard, de colis perdu ou de remise contestée, le client peut signaler l'incident et demander le traitement approprié conformément à la loi et aux politiques applicables."
        ]
      },
      {
        "heading": "Article 8. Réception et conformité",
        "paragraphs": [
          "Le client est invité à vérifier l'état et la conformité du produit à sa réception et à signaler rapidement toute anomalie. Un mécanisme opérationnel de 48 heures après livraison vérifiée peut être utilisé pour déterminer l'éligibilité interne des fonds du vendeur, sous réserve des litiges enregistrés. Ce délai financier ne limite ni n'éteint les droits légaux de l'acheteur."
        ]
      },
      {
        "heading": "Article 9. Annulation, retour et remboursement",
        "paragraphs": [
          "Les conditions d'annulation et de retour dépendent notamment de l'état de la commande, du produit concerné et des règles légales applicables. Un produit non livré, non conforme ou défectueux peut ouvrir droit aux mesures prévues par la loi, selon les circonstances. Toute demande doit pouvoir être enregistrée et suivie. L'approbation interne d'un remboursement ne signifie pas, à elle seule, que les fonds ont été effectivement restitués. La confirmation du remboursement intervient après vérification de son exécution par le prestataire concerné."
        ]
      },
      {
        "heading": "Article 10. Réclamations et litiges",
        "paragraphs": [
          "Le client peut déposer une réclamation auprès de [CONTACT À COMPLÉTER]. Il est invité à fournir la référence de commande, une description et les justificatifs disponibles. Le vendeur et, si nécessaire, le partenaire de livraison peuvent être invités à répondre. La plateforme recherche une résolution motivée et traçable, sans empêcher les recours légaux des parties."
        ]
      },
      {
        "heading": "Article 11. Responsabilités",
        "paragraphs": [
          "Chaque vendeur est responsable des informations qu'il publie et de ses obligations de vente. La plateforme assume les responsabilités qui lui incombent au titre de ses propres services et de la réglementation applicable. Aucune clause des présentes conditions ne peut exclure une responsabilité ou un droit que la loi interdit d'écarter."
        ]
      },
      {
        "heading": "Article 12. Données personnelles",
        "paragraphs": [
          "Les données nécessaires au traitement des commandes sont utilisées conformément à la politique de confidentialité de ZennShop et aux obligations applicables."
        ]
      },
      {
        "heading": "Article 13. Droit applicable et contact",
        "paragraphs": [
          "Les présentes conditions sont établies pour une activité exercée au Bénin. Les réclamations peuvent être recherchées à l'amiable, sans renonciation aux voies de recours compétentes.",
          "Contact clientèle : [À COMPLÉTER]."
        ]
      },
      {
        "heading": "Article 14. Protection des transactions",
        "paragraphs": [
          "Les sommes attribuées au vendeur restent en attente jusqu'à leur libération selon le Règlement de protection des transactions ZennShop. La protection initiale dure 48 heures après livraison vérifiée, sous réserve de confirmation anticipée, de litige et des contrôles applicables. Le règlement détaille la preuve de livraison, le blocage des fonds, leur disponibilité et le réexamen des décisions."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Dénomination sociale, forme juridique, siège social, RCCM, IFU et représentant légal de l'exploitant ZennShop",
      "Adresse et canal officiel définitif du service clientèle et des réclamations",
      "Validation juridique finale par les fondateurs et un conseil au Bénin",
      "Champ à compléter dans le texte source : [DÉNOMINATION, FORME, ADRESSE, RCCM, IFU ET CONTACT À COMPLÉTER]",
      "Champ à compléter dans le texte source : [CONTACT À COMPLÉTER]",
      "Champ à compléter dans le texte source : [À COMPLÉTER]"
    ],
    "relatedSlugs": [
      "cgu",
      "livraison",
      "remboursements",
      "annulation",
      "protection-transactions",
      "litiges"
    ]
  },
  {
    "slug": "confidentialite",
    "title": "Politique de confidentialité et données personnelles",
    "shortTitle": "Confidentialité",
    "category": "compliance",
    "audience": "Tout utilisateur",
    "summary": "Information transparente sur les données effectivement traitées par la plateforme (comptes, commandes, livraison, paiements PayDunya, KYC vendeur privé, messagerie) et formalités APDP restant à finaliser.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "PREPRODUCTION_NOTICE",
    "sourceReference": "Notice préparatoire de préproduction alignée sur les traitements techniques réels (le registre interne de conformité n'est pas publié publiquement)",
    "statusLabel": "Préproduction — responsable de traitement, durées et formalités APDP à valider",
    "subtitle": "Notice préparatoire — validation juridique et conformité APDP requises avant lancement",
    "preamble": [
      "Cette notice décrit, à titre de préproduction, les traitements de données personnelles effectivement mis en œuvre dans l'application ZennShop V1. Le registre interne préparatoire des traitements demeure un document confidentiel de conformité et n'est pas publié sur le site public."
    ],
    "sections": [
      {
        "heading": "1. Responsable du traitement",
        "paragraphs": [
          "Exploitant légal et responsable du traitement : [DÉNOMINATION SOCIALE, ADRESSE ET REPRÉSENTANT LÉGAL À CONFIRMER].",
          "Référent protection des données / contact dédié : [NOM OU SERVICE À DÉSIGNER] — contact technique actuel : contact@zennshop.com."
        ]
      },
      {
        "heading": "2. Données effectivement collectées par fonctionnalité",
        "paragraphs": [
          "Comptes utilisateurs : nom, prénom, adresse e-mail vérifiée, téléphone (facultatif), mot de passe haché (jamais stocké en clair), préférences de livraison et historique horodaté des acceptations juridiques (version, date, empreinte hachée de l'adresse IP).",
          "Commandes et livraisons : articles commandés, coordonnées destinataire, adresse ou point de retrait, suivi de livraison et code de confirmation de remise.",
          "Paiements et justificatifs : références de transactions, montants et statuts retournés par le prestataire de paiement (PayDunya). ZennShop ne stocke aucune donnée bancaire sensible ni code PIN Mobile Money.",
          "Vérification d'identité vendeur (KYC) et litiges : pièces d'identité (sans données biométriques), informations légales et justificatifs de réclamation stockés dans un espace objet strictement privé, accessibles uniquement aux personnes habilitées via liens temporaires signés.",
          "Messagerie plateforme : les messages échangés entre acheteurs et vendeurs font l'objet d'un chiffrement applicatif en base de données."
        ]
      },
      {
        "heading": "3. Conservation, sécurité et destinataires",
        "paragraphs": [
          "Les accès aux données sensibles (pièces KYC, dossiers de litiges, journaux d'audit) sont restreints aux administrateurs habilités et tracés. Les justificatifs KYC sont soumis à une politique de purge automatique configurable après décision administrative (les durées définitives restent à valider juridiquement).",
          "Les données nécessaires à l'exécution d'une commande sont partagées uniquement avec la boutique vendeuse concernée, le partenaire de livraison lorsqu'applicable et le prestataire de paiement (PayDunya)."
        ]
      },
      {
        "heading": "4. Vos droits et formalités réglementaires",
        "paragraphs": [
          "Conformément au cadre légal applicable au Bénin (Code du numérique et exigences de l'APDP), les personnes concernées disposent de droits d'accès, de rectification, d'opposition et de suppression selon les conditions légales applicables. Les formalités déclaratives ou d'autorisation éventuellement requises auprès de l'APDP restent à vérifier et accomplir avant toute mise en production commerciale."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Identification officielle du responsable de traitement et désignation du référent protection des données",
      "Validation juridique des bases légales et durées exactes de conservation par catégorie de données",
      "Vérification et accomplissement des formalités requises auprès de l'APDP (Bénin) avant lancement",
      "Finalisation de la liste contractuelle des sous-traitants techniques et des éventuels transferts hors Bénin"
    ],
    "relatedSlugs": [
      "kyc",
      "cookies",
      "mentions-legales",
      "cgu",
      "litiges"
    ]
  },
  {
    "slug": "cookies",
    "title": "Politique de gestion des cookies et traceurs",
    "shortTitle": "Cookies",
    "category": "compliance",
    "audience": "Tout visiteur",
    "summary": "Explication des cookies strictement nécessaires à la session, du stockage local des préférences et accès direct au panneau de gestion de votre consentement.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "PREPRODUCTION_NOTICE",
    "sourceReference": "Notice préparatoire alignée sur le composant réel CookieConsent et l'authentification httpOnly",
    "statusLabel": "Préproduction — inventaire définitif des traceurs à confirmer avant mise en production",
    "subtitle": "Notice préparatoire — reflète uniquement les mécanismes techniques réellement actifs",
    "preamble": [
      "La présente page détaille les cookies et stockages locaux effectivement utilisés sur ZennShop V1 afin de garantir le fonctionnement sécurisé du site et le respect de vos préférences."
    ],
    "sections": [
      {
        "heading": "1. Cookies et stockages strictement nécessaires (toujours actifs)",
        "paragraphs": [
          "Cookie d'authentification sécurisé (refresh_token, attribut HttpOnly, chemin restreint /api/v1/auth) : maintient la session des utilisateurs connectés et protège contre les accès non autorisés.",
          "Stockage local fonctionnel : mémorisation du panier d'achat, du choix de consentement cookies (clé zennshop:cookies-consent), et de l'état de session technique."
        ]
      },
      {
        "heading": "2. Préférences d'affichage",
        "paragraphs": [
          "Langue d'interface et préférences de navigation sélectionnées dans le sélecteur du site, enregistrées uniquement si vous choisissez de les conserver."
        ]
      },
      {
        "heading": "3. Mesure d'audience et traceurs tiers",
        "paragraphs": [
          "Le bandeau de consentement permet d'accepter ou de refuser la catégorie analytique sans bloquer la navigation. Aucun traceur publicitaire tiers non déclaré n'est activé par défaut en préproduction. Avant toute activation future d'un outil de mesure d'audience externe en production, cette liste sera mise à jour avec l'identité du fournisseur et la durée de conservation exacte."
        ]
      },
      {
        "heading": "4. Modifier vos choix à tout moment",
        "paragraphs": [
          "Vous pouvez modifier ou retirer votre consentement à tout moment en cliquant sur le bouton « Gérer mes préférences cookies » ci-dessous ou via le lien « Cookies » présent dans le pied de page."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Validation de la liste définitive des traceurs analytiques éventuellement déployés en production",
      "Confirmation des durées exactes de conservation de chaque cookie selon le domaine final HTTPS"
    ],
    "relatedSlugs": [
      "confidentialite",
      "mentions-legales",
      "cgu"
    ]
  },
  {
    "slug": "kyc",
    "title": "Politique de vérification d'identité (KYC) et certification boutique",
    "shortTitle": "Vérification KYC",
    "category": "compliance",
    "audience": "Vendeurs & Acheteurs",
    "summary": "Règles effectivement implémentées pour la vérification d'identité obligatoire du vendeur (KYC), la certification boutique facultative, le stockage privé chiffré et la purge automatique des pièces.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "PREPRODUCTION_NOTICE",
    "sourceReference": "Notice préparatoire strictement alignée sur l'implémentation KYC/R2 (docs/STORAGE_AND_KYC.md)",
    "statusLabel": "Préproduction — durées de rétention et cadre légal définitifs à valider",
    "subtitle": "Notice préparatoire — séparation KYC vendeur obligatoire / Certification boutique facultative",
    "preamble": [
      "Sur ZennShop, tout vendeur doit faire vérifier son identité avant de publier des produits, de recevoir des commandes ou de demander un retrait. La certification commerciale d'une boutique (badge « Boutique vérifiée ✓ ») est une démarche distincte et facultative dont le statut est affiché aux acheteurs."
    ],
    "sections": [
      {
        "heading": "1. Vérification d'identité vendeur (KYC) — obligatoire",
        "paragraphs": [
          "Le dossier KYC est rattaché au propriétaire légal du compte vendeur : une vérification approuvée couvre l'ensemble des boutiques appartenant au même titulaire.",
          "Pièces acceptées (sans aucune collecte biométrique) : Carte Nationale d'Identité (CNI, recto/verso), Certificat d'Identification Personnelle (CIP, recto/verso) ou Passeport (page d'identification). Pour les sociétés immatriculées, un justificatif d'immatriculation (extrait RCCM) est également requis.",
          "Tant que le KYC n'est pas approuvé, le vendeur peut préparer sa boutique et ses fiches produits en brouillon, mais ne peut ni publier activement ses articles, ni encaisser de commandes, ni effectuer de retrait."
        ]
      },
      {
        "heading": "2. Certification boutique — facultative",
        "paragraphs": [
          "Un vendeur dont le KYC est approuvé peut vendre librement. S'il souhaite obtenir le badge public « Boutique vérifiée ✓ », il peut soumettre une demande de certification spécifique pour chaque boutique concernée.",
          "En cas d'invalidation ultérieure du KYC vendeur, toute certification boutique active est automatiquement révoquée et les nouvelles ventes/retraits sont suspendus, sans affecter la traçabilité des commandes historiques."
        ]
      },
      {
        "heading": "3. Limites du contrôle manuel",
        "paragraphs": [
          "La vérification KYC est réalisée par examen humain administratif des documents transmis (lisibilité, intégrité technique des fichiers, cohérence visuelle des informations déclarées). Elle ne constitue pas une authentification cryptographique ni une interrogation automatisée de registres d'état civil gouvernementaux."
        ]
      },
      {
        "heading": "4. Stockage privé, traçabilité et purge automatique",
        "paragraphs": [
          "Les justificatifs KYC et de certification sont stockés dans un espace objet privé strictement séparé des médias publics (aucune URL publique permanente, aucune pièce jointe par e-mail). Les consultations administratives utilisent des liens signés temporaires à expiration courte (120 secondes par défaut) et sont journalisées.",
          "Une politique de rétention limitée programme automatiquement la suppression des fichiers bruts après décision (valeurs techniques par défaut en préproduction : 7 jours après approbation, 15 jours après refus, 24 heures après remplacement d'un fichier, 30 jours pour un brouillon abandonné — sauf mise sous conservation légale « legal hold » motivée), tout en conservant les métadonnées d'audit nécessaires."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Validation juridique des durées définitives de rétention et de purge des pièces d'identité au Bénin",
      "Confirmation des justificatifs acceptés par catégorie de vendeur et du responsable de traitement"
    ],
    "relatedSlugs": [
      "confidentialite",
      "contrat-vendeur",
      "commissions-retraits",
      "mentions-legales"
    ]
  },
  {
    "slug": "contrat-vendeur",
    "title": "Contrat d'adhésion vendeur",
    "shortTitle": "Contrat vendeur",
    "category": "sellers",
    "audience": "Vendeurs & Commerçants",
    "summary": "Conditions d'ouverture et d'exploitation d'une boutique sur ZennShop, vérification d'identité, livraison vérifiée, séquestre 48h, retraits et réponse aux litiges sous 24h.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Contrat vendeur.docx",
    "statusLabel": "Version de préproduction — à valider avant publication",
    "subtitle": "Version de préproduction — à valider avant publication",
    "preamble": [
      "Entre l'exploitant de la plateforme ZennShop, dont l'identité légale, l'immatriculation, l'adresse et les coordonnées figurent dans les mentions légales définitives (« ZennShop »), et la personne physique ou morale identifiée lors de son inscription en qualité de vendeur (« le Vendeur »), il est convenu ce qui suit."
    ],
    "sections": [
      {
        "heading": "Article 1. Objet et acceptation",
        "paragraphs": [
          "Le présent contrat encadre l'ouverture et l'exploitation d'une boutique sur ZennShop, la mise en vente de produits, l'exécution des commandes et les obligations financières. Il prend effet à l'acceptation explicite de ses conditions par le Vendeur, sous réserve de la validation de son compte. La version acceptée et la date de consentement doivent être conservées."
        ]
      },
      {
        "heading": "Article 2. Statut des parties",
        "paragraphs": [
          "Le Vendeur agit en son nom et pour son propre compte pour la vente des produits qu'il propose, sauf disposition particulière expressément convenue. ZennShop fournit les services de mise en relation, de gestion de commande et les fonctions de paiement et de suivi disponibles sur la plateforme. Le présent contrat ne crée ni relation de travail, ni société commune, ni mandat général de représentation entre les parties."
        ]
      },
      {
        "heading": "Article 3. Inscription et vérification",
        "paragraphs": [
          "Le Vendeur fournit des informations exactes sur son identité, ses coordonnées, son activité et, le cas échéant, son immatriculation. Il tient ces informations à jour. ZennShop peut demander des justificatifs raisonnablement nécessaires à la sécurité, à la prévention de la fraude et aux obligations légales, avec une protection adaptée des données. L'accès à certaines fonctions, notamment aux retraits, peut dépendre de la vérification du compte."
        ]
      },
      {
        "heading": "Article 4. Produits et annonces",
        "paragraphs": [
          "Le Vendeur ne publie que des produits qu'il est autorisé à commercialiser. Chaque annonce décrit loyalement le produit, son état, son prix, ses caractéristiques, sa disponibilité et les éventuelles restrictions. Les produits illicites, contrefaits, dangereux ou interdits par les règles applicables ne peuvent être proposés. Les catégories autorisées et interdites sont détaillées dans la politique dédiée."
        ]
      },
      {
        "heading": "Article 5. Prix et frais",
        "paragraphs": [
          "Le Vendeur fixe le prix de vente affiché sous réserve des règles applicables. Les commissions, frais et éventuels abonnements de ZennShop sont ceux présentés et acceptés dans la grille tarifaire en vigueur au moment de l'opération concernée. Aucun taux non communiqué ne peut être appliqué rétroactivement. Les frais de livraison et autres coûts éventuels doivent être présentés avant validation de la commande. Le Vendeur demeure responsable de ses obligations fiscales propres."
        ]
      },
      {
        "heading": "Article 6. Commandes et disponibilité",
        "paragraphs": [
          "Le Vendeur s'engage à honorer les commandes valablement acceptées, à maintenir ses stocks à jour et à informer sans délai l'acheteur et ZennShop de toute impossibilité d'exécution. Il ne doit pas marquer artificiellement une commande comme expédiée ou livrée. Les annulations et leurs conséquences sont régies par la politique d'annulation et les droits légaux applicables."
        ]
      },
      {
        "heading": "Article 7. Préparation et livraison",
        "paragraphs": [
          "Le Vendeur prépare et emballe les produits de façon adaptée. Lorsque la livraison relève du Vendeur, il en assure la bonne exécution ; lorsqu'elle est confiée à un partenaire, les responsabilités sont précisées selon le mode de livraison retenu et la réglementation. Une livraison vérifiée et horodatée, et non une simple déclaration unilatérale, déclenche la période de protection financière décrite au Règlement de protection des transactions ZennShop. Le parcours normal de remise peut utiliser un code de confirmation et une méthode alternative en cas d'impossibilité."
        ]
      },
      {
        "heading": "Article 8. Paiement et portefeuille vendeur",
        "paragraphs": [
          "Les paiements sont traités au moyen du prestataire de paiement intégré, notamment PayDunya, selon les moyens effectivement proposés. Après confirmation fiable du paiement, la part nette attribuable au Vendeur apparaît dans son portefeuille interne comme « en attente ». Les états « en attente », « bloqué », « disponible » et « retrait exécuté » sont distincts. Le portefeuille constitue un suivi comptable des droits du Vendeur ; la circulation effective des fonds dépend du prestataire de paiement et des modalités contractuelles applicables."
        ]
      },
      {
        "heading": "Article 9. Protection financière de 48 heures",
        "paragraphs": [
          "La période initiale de protection est de 48 heures à compter d'une livraison vérifiée. Une confirmation explicite de conformité par l'acheteur peut permettre une libération anticipée. À défaut de contestation bloquante, les fonds deviennent éligibles à la disponibilité au terme des 48 heures, sous réserve des vérifications nécessaires. Un litige ouvert pendant cette période suspend la libération des sommes concernées, y compris après son expiration. Les modalités détaillées sont fixées par le Règlement de protection des transactions ZennShop."
        ]
      },
      {
        "heading": "Article 10. Retraits",
        "paragraphs": [
          "Le Vendeur peut demander le retrait de tout ou partie de son solde effectivement disponible, dans les limites et selon les modalités de la politique de portefeuille et de retraits. Une demande ne peut débiter des sommes en attente ou bloquées. Le retrait n'est réputé exécuté qu'après confirmation de l'opération réelle par le prestataire. Les frais, plafonds et délais applicables doivent être communiqués avant confirmation de la demande."
        ]
      },
      {
        "heading": "Article 11. Retours, remboursements et réclamations",
        "paragraphs": [
          "Le Vendeur respecte les droits légaux des acheteurs et les politiques de retour, de remboursement et de gestion des litiges. Il coopère de bonne foi, communique les informations utiles et ne fait pas obstacle aux vérifications. Une décision interne d'accorder un remboursement ne constitue pas la preuve de son exécution financière. Les régularisations sur le portefeuille doivent être justifiées, traçables et cohérentes avec les montants effectivement remboursés ou dus."
        ]
      },
      {
        "heading": "Article 12. Réponse aux litiges",
        "paragraphs": [
          "Lorsqu'un litige est notifié, le Vendeur dispose d'un délai initial de 24 heures après réception valable de la notification pour présenter sa première réponse. Une prolongation raisonnable peut être accordée. Son silence ne prouve pas automatiquement une faute. ZennShop examine contradictoirement les éléments pertinents et motive toute décision financière, avec possibilité de réexamen, selon le Règlement de protection des transactions."
        ]
      },
      {
        "heading": "Article 13. Obligations de qualité et de conformité",
        "paragraphs": [
          "Le Vendeur garantit disposer des droits nécessaires sur ses produits et contenus, respecter les règles de sécurité, d'étiquetage, d'information et de garantie applicables et ne pas tromper les acheteurs. Il prend en charge les conséquences de ses manquements dans les limites prévues par la loi et le contrat. ZennShop reste responsable de ses propres obligations et fautes ; aucune stipulation ne limite les droits impératifs des consommateurs."
        ]
      },
      {
        "heading": "Article 14. Intégrité et lutte contre la fraude",
        "paragraphs": [
          "Sont interdits les fausses commandes, faux avis, faux justificatifs de livraison, manipulations de preuve, contournements de paiement et tentatives de remboursement abusif. En présence d'indices sérieux, ZennShop peut prendre des mesures conservatoires proportionnées, notamment suspendre une fonctionnalité ou bloquer les fonds concernés, en informant le Vendeur lorsque cela est possible et légalement approprié. Une suspicion ne vaut pas preuve de fraude."
        ]
      },
      {
        "heading": "Article 15. Données personnelles et confidentialité",
        "paragraphs": [
          "Chaque partie utilise les données de commande uniquement pour les finalités légitimes de la vente, de la livraison, du service après-vente et de ses obligations légales. Le Vendeur ne peut exploiter les coordonnées des acheteurs pour une prospection étrangère à la commande sans base légale appropriée. Les accès, durées de conservation et responsabilités de traitement sont précisés par les politiques de confidentialité et, lorsque nécessaire, par un accord spécifique de protection des données."
        ]
      },
      {
        "heading": "Article 16. Propriété intellectuelle",
        "paragraphs": [
          "Le Vendeur conserve les droits sur les contenus dont il est titulaire et accorde à ZennShop, pour la durée de leur publication et les besoins de promotion de ses annonces sur la plateforme, une autorisation non exclusive de reproduction et d'affichage. Il garantit disposer des droits nécessaires sur les images, marques et descriptions utilisées. Les éléments propres à ZennShop restent protégés."
        ]
      },
      {
        "heading": "Article 17. Suspension et résiliation",
        "paragraphs": [
          "Le Vendeur peut demander la fermeture de sa boutique, sous réserve du traitement des commandes, remboursements et obligations en cours. ZennShop peut suspendre ou résilier l'accès pour manquement grave, fraude établie, activité illicite ou risque sérieux justifiant une mesure immédiate. Sauf urgence ou impossibilité légale, la mesure est notifiée avec ses motifs et une possibilité de réponse. La fermeture du compte ne supprime ni les dettes, ni les droits de réclamation, ni les obligations de conservation légalement applicables."
        ]
      },
      {
        "heading": "Article 18. Modification des conditions",
        "paragraphs": [
          "Toute modification substantielle est portée à la connaissance du Vendeur dans un délai raisonnable avant son entrée en vigueur, sauf nécessité légale ou de sécurité. Les nouvelles commissions ou conditions financières ne s'appliquent pas rétroactivement aux transactions déjà conclues. Lorsque le droit applicable l'exige, une nouvelle acceptation est recueillie."
        ]
      },
      {
        "heading": "Article 19. Réclamations, droit applicable et recours",
        "paragraphs": [
          "Les parties privilégient une résolution amiable des difficultés. Les réclamations peuvent être adressées au canal officiel de support indiqué dans les mentions légales. Le contrat est soumis au droit applicable au Bénin, sous réserve des règles impératives protectrices. Aucune clause ne prive les parties de leurs recours légaux."
        ]
      },
      {
        "heading": "Article 20. Documents contractuels",
        "paragraphs": [
          "Le présent contrat s'articule avec les CGU, les CGV, le Règlement de protection des transactions, les politiques de livraison, d'annulation, de retours et remboursements, de gestion des litiges et la grille tarifaire acceptée. En cas de contradiction, les règles légales impératives prévalent ; les stipulations particulières expressément acceptées priment pour leur objet, sans réduire les droits légalement garantis."
        ]
      }
    ],
    "annexLines": [
      "Identification de l'exploitant : [DÉNOMINATION, FORME JURIDIQUE, RCCM/IFU, SIÈGE ET CONTACT À COMPLÉTER AVANT PUBLICATION]",
      "Date d'entrée en vigueur : [À COMPLÉTER]"
    ],
    "pendingItems": [
      "Identité légale complète de l'exploitant (dénomination, forme, RCCM/IFU, siège social, contact)",
      "Date d'entrée en vigueur définitive",
      "Grille tarifaire et taux de commissions validés par les fondateurs",
      "Champ à compléter dans le texte source : [DÉNOMINATION, FORME JURIDIQUE, RCCM/IFU, SIÈGE ET CONTACT À COMPLÉTER AVANT PUBLICATION]",
      "Champ à compléter dans le texte source : [À COMPLÉTER]"
    ],
    "relatedSlugs": [
      "commissions-retraits",
      "produits-interdits",
      "kyc",
      "protection-transactions",
      "facturation-justificatifs"
    ]
  },
  {
    "slug": "commissions-retraits",
    "title": "Politique de commissions, portefeuille vendeur et retraits",
    "shortTitle": "Commissions & retraits",
    "category": "sellers",
    "audience": "Vendeurs & Commerçants",
    "summary": "Calcul des montants nets attribués aux vendeurs, états distincts du portefeuille interne (en attente, bloqué, disponible, retrait en cours/exécuté) et règles de retrait.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Politique de commissions, portefeuille et retraits.docx",
    "statusLabel": "Projet soumis à validation des fondateurs",
    "subtitle": "Projet soumis à validation des fondateurs",
    "preamble": [],
    "sections": [
      {
        "heading": "Article 1. Objet",
        "paragraphs": [
          "Cette politique décrit le calcul des montants dus aux vendeurs, les états du portefeuille interne et les demandes de retrait. Elle complète le Contrat vendeur et le Règlement de protection des transactions."
        ]
      },
      {
        "heading": "Article 2. Prix, commission et montant net",
        "paragraphs": [
          "Pour une commande, la part du vendeur correspond au prix des articles encaissé, diminué des commissions et frais contractuellement applicables, ainsi que des remboursements et ajustements justifiés. Les frais de livraison et taxes sont traités selon leur bénéficiaire réel. Le détail du calcul est affiché au vendeur et enregistré pour chaque transaction. Aucun taux de commission n'est fixé par ce projet : la grille tarifaire doit être approuvée séparément."
        ]
      },
      {
        "heading": "Article 3. Information tarifaire",
        "paragraphs": [
          "Le taux de commission, l'assiette de calcul, les frais éventuels du prestataire de paiement, les coûts de retrait, les taxes et les conditions d'abonnement sont communiqués avant acceptation. Les modifications n'affectent pas rétroactivement les ventes déjà conclues. Une facture ou un relevé détaillé doit être accessible selon les obligations applicables."
        ]
      },
      {
        "heading": "Article 4. États du portefeuille",
        "paragraphs": [
          "« En attente » : montant attribué au vendeur mais non retirable.",
          "« Bloqué » : montant faisant l'objet d'un litige, d'une demande de remboursement ou d'une mesure de sécurité justifiée.",
          "« Disponible » : montant pouvant faire l'objet d'une demande de retrait.",
          "« Retrait en cours » : demande acceptée mais transfert non encore confirmé.",
          "« Retrait exécuté » : transfert effectivement confirmé par le prestataire.",
          "Les soldes ne doivent jamais être confondus avec un compte bancaire ou un dépôt réglementé du vendeur."
        ]
      },
      {
        "heading": "Article 5. Naissance et disponibilité du solde",
        "paragraphs": [
          "La commande n'est considérée comme payée qu'après confirmation fiable du prestataire. Le solde vendeur est d'abord « en attente ». Il devient éligible à la disponibilité après la livraison vérifiée et la période initiale de protection de 48 heures, sauf confirmation anticipée, litige ou autre blocage justifié, conformément au Règlement de protection des transactions."
        ]
      },
      {
        "heading": "Article 6. Retraits",
        "paragraphs": [
          "Le vendeur peut demander le retrait d'un montant inférieur ou égal à son solde disponible, sous réserve des contrôles et limites annoncés. Une même somme ne peut être engagée dans plusieurs retraits. Une demande de retrait réserve le montant correspondant jusqu'à confirmation ou échec. En cas d'échec confirmé, le montant est rétabli dans l'état approprié sans création de solde fictif."
        ]
      },
      {
        "heading": "Article 7. Vérification et délais",
        "paragraphs": [
          "Le vendeur doit renseigner des coordonnées de paiement valides et satisfaire aux vérifications nécessaires. Les moyens de paiement, minimums, maximums, frais et délais estimés seront précisés dans une annexe tarifaire après validation des fondateurs et confirmation des capacités du prestataire. Aucun délai non vérifié n'est garanti ici."
        ]
      },
      {
        "heading": "Article 8. Litiges, remboursements et corrections",
        "paragraphs": [
          "Les sommes effectivement contestées peuvent être bloquées de façon proportionnée. Tout remboursement, débit ou correction fait l'objet d'un motif, d'une référence de commande et d'une écriture traçable. Une décision interne n'est pas une preuve de transfert de fonds. Les remboursements après retrait sont traités selon les droits applicables et les modalités contractuelles de régularisation, sans prélèvement arbitraire."
        ]
      },
      {
        "heading": "Article 9. Transparence et contrôle",
        "paragraphs": [
          "Le vendeur accède à l'historique de ses ventes, commissions, mouvements de solde et demandes de retrait. ZennShop met en place des contrôles contre les doubles écritures, retraits concurrents et changements de statut non autorisés. Toute anomalie peut être signalée au support."
        ]
      },
      {
        "heading": "Article 10. Réclamations et modifications",
        "paragraphs": [
          "Les contestations financières suivent la politique de gestion des litiges et le Règlement de protection des transactions. Toute modification substantielle de cette politique est communiquée avant application, sous réserve des nécessités légales et de sécurité."
        ]
      }
    ],
    "annexLines": [
      "ANNEXE À VALIDER : taux par formule vendeur ; assiette des commissions ; frais PayDunya ; frais de retrait ; minimum/maximum de retrait ; délais de traitement ; traitement des frais en cas de remboursement ; taxes et justificatifs."
    ],
    "pendingItems": [
      "Taux de commission définitifs par formule vendeur et assiette exacte",
      "Frais PayDunya, frais de retrait, montants minimums/maximums et délais de traitement confirmés avec le prestataire",
      "Traitement fiscal des commissions et des frais en cas de remboursement"
    ],
    "relatedSlugs": [
      "contrat-vendeur",
      "protection-transactions",
      "facturation-justificatifs",
      "litiges"
    ]
  },
  {
    "slug": "produits-interdits",
    "title": "Charte des produits autorisés et interdits",
    "shortTitle": "Produits interdits",
    "category": "sellers",
    "audience": "Vendeurs & Acheteurs",
    "summary": "Conditions de publication des produits et annonces, produits interdits, catégories réglementées, produits d'occasion/reconditionnés et règles de modération.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Charte des produits autorisés et interdits(1).docx",
    "statusLabel": "Version de travail — catégories à confirmer",
    "subtitle": "Version de travail — catégories à confirmer",
    "preamble": [],
    "sections": [
      {
        "heading": "Article 1. Objet",
        "paragraphs": [
          "La charte fixe les conditions de publication des produits et annonces sur ZennShop. Elle complète le Contrat vendeur, les CGV et les règles applicables au Bénin."
        ]
      },
      {
        "heading": "Article 2. Produits autorisés",
        "paragraphs": [
          "Un produit peut être proposé si sa vente est légale, si le vendeur est autorisé à le commercialiser et si les informations nécessaires à l'acheteur sont disponibles. L'acceptation d'une catégorie par la plateforme ne dispense pas le vendeur de ses obligations légales."
        ]
      },
      {
        "heading": "Article 3. Produits interdits",
        "paragraphs": [
          "Sont notamment interdits les contrefaçons, les biens volés, les documents falsifiés, les produits dont la commercialisation est illicite et les offres destinées à tromper ou escroquer les acheteurs. La liste détaillée des catégories interdites par décision commerciale de ZennShop sera arrêtée par les fondateurs avant publication."
        ]
      },
      {
        "heading": "Article 4. Catégories réglementées",
        "paragraphs": [
          "Les produits soumis à licence, autorisation, contrôle sanitaire ou règles particulières ne sont admis que si les conditions légales sont satisfaites et si la plateforme a décidé d'ouvrir cette catégorie. La preuve des autorisations peut être demandée dans une mesure proportionnée."
        ]
      },
      {
        "heading": "Article 5. Informations des annonces",
        "paragraphs": [
          "Le vendeur indique le prix, les caractéristiques essentielles, l'état du produit, les défauts connus, la disponibilité, les conditions de livraison et les coûts additionnels. Les photographies doivent représenter loyalement le produit. Les faux avis, fausses promotions et descriptions trompeuses sont interdits."
        ]
      },
      {
        "heading": "Article 6. Produits d'occasion et reconditionnés",
        "paragraphs": [
          "Le vendeur distingue clairement le neuf, l'occasion et le reconditionné, précise l'usure et les accessoires manquants et respecte les garanties légales applicables."
        ]
      },
      {
        "heading": "Article 7. Contrôle et modération",
        "paragraphs": [
          "ZennShop peut demander une correction, suspendre la visibilité d'une annonce ou retirer un produit en cas de risque sérieux ou de non-conformité. La mesure est proportionnée, motivée lorsque cela est possible et susceptible de réexamen."
        ]
      },
      {
        "heading": "Article 8. Commandes déjà passées",
        "paragraphs": [
          "Le retrait d'une annonce n'annule pas automatiquement les commandes existantes. Les conséquences sont traitées selon les politiques d'annulation, de livraison, de remboursement et de protection des transactions."
        ]
      }
    ],
    "annexLines": [
      "ANNEXE À VALIDER",
      "Catégories ouvertes au lancement ; catégories interdites par politique interne ; produits soumis à justificatifs ; procédure de modération ; traitement des signalements."
    ],
    "pendingItems": [
      "Liste précise des catégories ouvertes au lancement, interdites par politique interne ou soumises à contrôle préalable",
      "Justificatifs exigés par catégorie réglementée et procédure détaillée de recours en modération"
    ],
    "relatedSlugs": [
      "contrat-vendeur",
      "cgu",
      "cgv",
      "litiges"
    ]
  },
  {
    "slug": "livraison",
    "title": "Politique de livraison",
    "shortTitle": "Livraison",
    "category": "buyers",
    "audience": "Acheteurs, Vendeurs & Livreurs",
    "summary": "Acheminement des commandes locales et interurbaines, code de confirmation de remise, absence du destinataire, incidents et déclenchement de la protection 48h.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Politique de livraison.docx",
    "statusLabel": "Version de préproduction — à valider avant mise en production",
    "subtitle": "Dernière mise à jour : 23 novembre 2026",
    "preamble": [],
    "sections": [
      {
        "heading": "Article 1. Champ d'application",
        "paragraphs": [
          "La présente politique décrit les règles applicables à l'acheminement des commandes effectuées sur ZennShop. La livraison peut être assurée par le vendeur, un livreur indépendant ou une agence partenaire, selon les options effectivement proposées lors de la commande."
        ]
      },
      {
        "heading": "Article 2. Informations précontractuelles",
        "paragraphs": [
          "Avant le paiement, l'acheteur doit connaître les modalités de livraison disponibles, les frais applicables, la destination et le délai annoncé ou les éléments permettant de le déterminer. Toute modification substantielle après commande nécessite une information appropriée et, lorsque cela est requis, l'accord du client."
        ]
      },
      {
        "heading": "Article 3. Préparation et remise au transporteur",
        "paragraphs": [
          "Le vendeur prépare un produit conforme à la commande et l'emballe de manière adaptée à sa nature. Il communique les informations nécessaires à la remise, sans divulguer des données personnelles sans nécessité. La prise en charge du colis est enregistrée lorsqu'un mécanisme de suivi est disponible."
        ]
      },
      {
        "heading": "Article 4. Livraison et suivi",
        "paragraphs": [
          "Les étapes de livraison peuvent être communiquées dans l'espace de suivi de la commande. Les estimations de délai ne doivent pas être présentées comme des garanties lorsqu'elles ne le sont pas. En cas d'incident ou de retard important, le client peut demander une information actualisée et exercer les droits qui lui sont reconnus."
        ]
      },
      {
        "heading": "Article 5. Réception du colis",
        "paragraphs": [
          "Le destinataire doit pouvoir vérifier, dans des conditions raisonnables, que le colis reçu correspond à la commande. Un code de remise ou un justificatif peut être demandé pour confirmer la livraison. Le code ne doit être transmis qu'au moment de la remise effective et par le canal prévu."
        ]
      },
      {
        "heading": "Article 6. Absence du destinataire",
        "paragraphs": [
          "Si le destinataire est absent ou injoignable, le partenaire de livraison signale l'incident. Une nouvelle tentative, un retrait à un point convenu ou une autre solution peut être proposée. Les frais supplémentaires éventuels ne peuvent être exigés que s'ils ont été annoncés et acceptés conformément aux règles applicables."
        ]
      },
      {
        "heading": "Article 7. Retard, perte et dommage",
        "paragraphs": [
          "Un retard, une perte ou un dommage peut être signalé à [CONTACT SERVICE CLIENT À COMPLÉTER], avec la référence de commande et les éléments disponibles. ZennShop coordonne, selon son rôle, la collecte d'informations auprès du vendeur et du transporteur. La détermination des responsabilités et des mesures correctives tient compte du contrat et de la loi."
        ]
      },
      {
        "heading": "Article 8. Livraison contestée",
        "paragraphs": [
          "Lorsqu'un colis est indiqué comme livré mais que le client conteste l'avoir reçu, les justificatifs de remise et les informations de suivi sont examinés. Aucun élément isolé, y compris un statut informatique, ne doit conduire automatiquement au rejet d'une réclamation fondée."
        ]
      },
      {
        "heading": "Article 9. Livraisons interurbaines",
        "paragraphs": [
          "Les trajets entre villes peuvent être confiés à des partenaires autorisés selon les services disponibles. Les modalités de dépôt, de transport et de récupération sont communiquées au client avant confirmation. Les options non opérationnelles ne doivent pas être annoncées comme disponibles."
        ]
      },
      {
        "heading": "Article 10. Réclamations et droits du client",
        "paragraphs": [
          "La livraison peut donner lieu à une demande d'annulation, de remplacement, de retour ou de remboursement dans les conditions prévues par les CGV et la réglementation. La confirmation technique de livraison et le délai interne de libération des fonds du vendeur ne suppriment pas ces droits."
        ]
      },
      {
        "heading": "Article 11. Contact",
        "paragraphs": [
          "Assistance livraison : [À COMPLÉTER]. Exploitant légal et adresse : [À COMPLÉTER]."
        ]
      },
      {
        "heading": "Article 12. Livraison vérifiée et protection de la commande",
        "paragraphs": [
          "La livraison vérifiée et horodatée déclenche la période de protection financière de 48 heures décrite dans le Règlement de protection des transactions ZennShop. Le parcours normal utilise un code de remise, avec une vérification alternative en cas d'impossibilité. Le code ou le statut « livré » ne constitue pas à lui seul une preuve irréfutable en cas de contestation."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Coordonnées définitives du service d'assistance livraison",
      "Identité de l'exploitant légal et adresse physique",
      "Zones desservies confirmées, tarifs définitifs et procédure alternative au code de remise",
      "Champ à compléter dans le texte source : [CONTACT SERVICE CLIENT À COMPLÉTER]",
      "Champ à compléter dans le texte source : [À COMPLÉTER]"
    ],
    "relatedSlugs": [
      "cgv",
      "partenaires-livraison",
      "protection-transactions",
      "remboursements"
    ]
  },
  {
    "slug": "partenaires-livraison",
    "title": "Conditions partenaires de livraison (livreurs & agences)",
    "shortTitle": "Partenaires livraison",
    "category": "sellers",
    "audience": "Livreurs indépendants & Agences",
    "summary": "Cadre contractuel préparatoire pour les prestations de collecte, transport, remise avec code de confirmation, gestion des incidents et confidentialité des données destinataires.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Accord de partenariat de livraison.docx",
    "statusLabel": "Projet de contrat à compléter et signer — aucune tarification approuvée",
    "subtitle": "Projet de contrat à compléter et à signer",
    "preamble": [
      "Entre l'exploitant légal de ZennShop [IDENTITÉ À COMPLÉTER] et le partenaire de livraison [IDENTITÉ, IMMATRICULATION ET CONTACT À COMPLÉTER]."
    ],
    "sections": [
      {
        "heading": "Article 1. Objet",
        "paragraphs": [
          "Le partenaire assure les prestations de collecte, transport et remise de colis qui lui sont confiées et qu'il accepte, selon les zones et conditions convenues en annexe."
        ]
      },
      {
        "heading": "Article 2. Indépendance et autorisations",
        "paragraphs": [
          "Le partenaire organise son activité sous sa responsabilité, avec les moyens, assurances et autorisations légalement requis. Le présent accord ne crée pas de relation salariale par lui-même ; la qualification réelle dépend toutefois des conditions d'exécution."
        ]
      },
      {
        "heading": "Article 3. Prise en charge",
        "paragraphs": [
          "À la collecte, le partenaire vérifie la référence de commande, l'identification du colis, son état apparent et les instructions de remise. Toute anomalie visible est signalée avant départ. Les informations personnelles du destinataire sont utilisées uniquement pour la livraison."
        ]
      },
      {
        "heading": "Article 4. Livraison et preuve de remise",
        "paragraphs": [
          "La remise doit être effectuée au destinataire ou à une personne autorisée. Le parcours normal utilise un code de confirmation associé à la commande, avec horodatage et identification du responsable de livraison. Si le code ne peut être utilisé, le partenaire applique la procédure alternative approuvée par ZennShop. Un simple changement de statut ne suffit pas en cas de contestation sérieuse. Le partenaire ne doit jamais demander au client de confirmer une livraison avant remise effective."
        ]
      },
      {
        "heading": "Article 5. Incidents",
        "paragraphs": [
          "En cas d'adresse erronée, d'absence du destinataire, de colis endommagé, perdu, refusé ou contesté, le partenaire signale rapidement l'incident et conserve les éléments utiles. Aucune destruction, réexpédition ou remise à un tiers non autorisé ne peut être décidée sans procédure applicable."
        ]
      },
      {
        "heading": "Article 6. Délais et qualité",
        "paragraphs": [
          "Les zones couvertes, horaires, délais estimés, tentatives de livraison et modalités de retour sont définis dans l'annexe opérationnelle. Le partenaire informe ZennShop des retards prévisibles. Les délais non contractualisés ne sont pas garantis."
        ]
      },
      {
        "heading": "Article 7. Tarification et paiement",
        "paragraphs": [
          "Le prix des prestations, les frais additionnels autorisés, les justificatifs et les modalités de règlement sont définis dans une annexe financière signée. Aucun supplément non annoncé ne peut être imposé au client."
        ]
      },
      {
        "heading": "Article 8. Responsabilité",
        "paragraphs": [
          "Chaque partie répond de ses propres fautes et manquements selon le droit applicable. Les conditions de prise en charge des pertes, dommages, vols et livraisons erronées doivent être définies en annexe, en tenant compte des assurances et des limites légalement admissibles. Aucune clause ne supprime les droits impératifs du consommateur."
        ]
      },
      {
        "heading": "Article 9. Confidentialité et données",
        "paragraphs": [
          "Le partenaire protège les coordonnées des clients, interdit leur réutilisation commerciale non autorisée et limite leur accès aux personnes participant à la prestation. Les incidents de sécurité sont signalés sans délai injustifié. Un accord spécifique de protection des données est conclu lorsque nécessaire."
        ]
      },
      {
        "heading": "Article 10. Litiges et coopération",
        "paragraphs": [
          "Le partenaire transmet les éléments de livraison nécessaires à l'examen contradictoire d'une réclamation, dans un délai raisonnable. La période de protection financière des commandes est définie dans le Règlement de protection des transactions ZennShop ; elle ne crée pas, à elle seule, une obligation de paiement au partenaire."
        ]
      },
      {
        "heading": "Article 11. Durée, suspension et fin",
        "paragraphs": [
          "La durée, le préavis et les conditions de résiliation sont fixés dans les conditions particulières. En cas de manquement grave ou de risque immédiat, une suspension proportionnée peut être décidée. Les livraisons et litiges en cours doivent être traités selon une procédure de transition."
        ]
      },
      {
        "heading": "Article 12. Droit applicable et signatures",
        "paragraphs": [
          "Le contrat est soumis au droit applicable au Bénin, sous réserve des règles impératives. Les parties recherchent d'abord une solution amiable sans renoncer aux recours légaux."
        ]
      }
    ],
    "annexLines": [
      "ANNEXES À VALIDER : zones et prix ; délais ; assurances ; responsabilité en cas de perte ; procédure alternative au code ; gestion des retours ; interlocuteurs ; durée et préavis.",
      "Fait à [LIEU], le [DATE].",
      "Pour ZennShop : [NOM, QUALITÉ, SIGNATURE].",
      "Pour le partenaire : [NOM, QUALITÉ, SIGNATURE]."
    ],
    "pendingItems": [
      "Identité légale de l'exploitant ZennShop et du partenaire signataire",
      "Annexes opérationnelles et financières (zones, grilles tarifaires, délais, assurances, responsabilité perte/avarie)",
      "Durée contractuelle, préavis et interlocuteurs dédiés",
      "Champ à compléter dans le texte source : [IDENTITÉ À COMPLÉTER]",
      "Champ à compléter dans le texte source : [IDENTITÉ, IMMATRICULATION ET CONTACT À COMPLÉTER]",
      "Champ à compléter dans le texte source : [LIEU]",
      "Champ à compléter dans le texte source : [DATE]",
      "Champ à compléter dans le texte source : [NOM, QUALITÉ, SIGNATURE]"
    ],
    "relatedSlugs": [
      "livraison",
      "protection-transactions",
      "litiges",
      "confidentialite"
    ]
  },
  {
    "slug": "remboursements",
    "title": "Politique de retours et remboursements",
    "shortTitle": "Retours & remboursements",
    "category": "buyers",
    "audience": "Acheteurs & Vendeurs",
    "summary": "Motifs de retour et remboursement, instruction contradictoire, distinction stricte entre approbation interne et restitution effectivement exécutée par le prestataire.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Politique de retours et remboursements.docx",
    "statusLabel": "Version de préproduction — à valider avant mise en production",
    "subtitle": "Dernière mise à jour : 23 novembre 2026",
    "preamble": [],
    "sections": [
      {
        "heading": "Article 1. Objet",
        "paragraphs": [
          "La présente politique organise les demandes de retour, de remplacement et de remboursement liées aux achats réalisés sur ZennShop. Elle complète les conditions générales de vente et respecte les droits impératifs reconnus aux acheteurs."
        ]
      },
      {
        "heading": "Article 2. Situations pouvant justifier une demande",
        "paragraphs": [
          "Une demande peut notamment concerner un produit non reçu, endommagé, défectueux, différent de la description ou livré en quantité incorrecte, ainsi qu'une commande annulée dans les conditions applicables. Les circonstances et les justificatifs sont examinés au cas par cas."
        ]
      },
      {
        "heading": "Article 3. Dépôt d'une demande",
        "paragraphs": [
          "Le client transmet sa demande au moyen du dispositif effectivement disponible ou à [CONTACT À COMPLÉTER]. Il indique la référence de commande, le problème rencontré et les éléments disponibles. Les photos et justificatifs peuvent aider au traitement, sans constituer une exigence absolue lorsqu'ils sont impossibles à fournir."
        ]
      },
      {
        "heading": "Article 4. Enregistrement et instruction",
        "paragraphs": [
          "Chaque demande reçue doit être enregistrée et suivie. ZennShop peut recueillir les observations du vendeur et, lorsque nécessaire, du partenaire de livraison. La décision tient compte de la description du produit, des échanges, des preuves de livraison et des dispositions légales applicables."
        ]
      },
      {
        "heading": "Article 5. Modalités de retour",
        "paragraphs": [
          "Lorsque le retour est justifié et nécessaire, le client reçoit des instructions claires sur le lieu, le mode de remise et les précautions d'emballage. La répartition des frais de retour dépend du motif et du droit applicable. Les biens dont le retour est matériellement impossible ou soumis à des règles particulières sont traités selon leur nature et la réglementation."
        ]
      },
      {
        "heading": "Article 6. Solutions possibles",
        "paragraphs": [
          "Selon les circonstances, la solution peut consister en une correction de livraison, un remplacement, une réparation lorsque pertinente, une réduction du prix ou un remboursement total ou partiel. Le choix et les conditions d'application doivent respecter les droits de l'acheteur et les obligations du vendeur."
        ]
      },
      {
        "heading": "Article 7. Exécution des remboursements",
        "paragraphs": [
          "L'approbation d'une demande ne constitue pas la preuve d'un remboursement effectif. ZennShop doit suivre l'opération auprès du prestataire de paiement et distinguer les statuts « accepté », « en cours » et « exécuté ». Les délais de restitution applicables sont ceux prévus par les textes et les conditions valablement communiquées. Aucun délai technique non vérifié n'est promis ici."
        ]
      },
      {
        "heading": "Article 8. Fonds du vendeur",
        "paragraphs": [
          "La plateforme peut retenir temporairement certaines allocations liées à une commande contestée dans les conditions contractuelles et réglementaires applicables. La règle opérationnelle de libération des fonds après 48 heures sans contestation ne supprime pas les droits de réclamation ultérieurs. Toute régularisation financière doit être tracée et ne pas conduire à un solde fictif."
        ]
      },
      {
        "heading": "Article 9. Contestation d'une décision",
        "paragraphs": [
          "Le client ou le vendeur peut demander un réexamen motivé en fournissant des éléments complémentaires. La procédure interne ne prive personne de ses recours légaux."
        ]
      },
      {
        "heading": "Article 10. Contact",
        "paragraphs": [
          "Service réclamations et remboursements : [À COMPLÉTER]."
        ]
      },
      {
        "heading": "Article 11. Protection des fonds et remboursements",
        "paragraphs": [
          "Lorsqu'une réclamation recevable affecte une commande, les fonds concernés peuvent être bloqués selon le Règlement de protection des transactions ZennShop. La période initiale de protection est de 48 heures après livraison vérifiée. Son expiration ne supprime pas les droits légaux de remboursement. L'acceptation d'un remboursement ne vaut pas confirmation de son exécution par le prestataire de paiement."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Canal officiel définitif du service réclamations et remboursements",
      "Délais techniques de restitution confirmés auprès du prestataire de paiement",
      "Conditions de prise en charge des frais de retour par catégorie",
      "Champ à compléter dans le texte source : [CONTACT À COMPLÉTER]",
      "Champ à compléter dans le texte source : [À COMPLÉTER]"
    ],
    "relatedSlugs": [
      "cgv",
      "annulation",
      "protection-transactions",
      "litiges",
      "facturation-justificatifs"
    ]
  },
  {
    "slug": "annulation",
    "title": "Politique d'annulation des commandes",
    "shortTitle": "Annulation",
    "category": "buyers",
    "audience": "Acheteurs & Vendeurs",
    "summary": "Modalités d'annulation avant ou après expédition, indisponibilité signalée par le vendeur et traitement de la restitution des commandes déjà payées.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Politique d_annulation des commandes.docx",
    "statusLabel": "Version de préproduction — à valider avant mise en production",
    "subtitle": "Dernière mise à jour : 23 novembre 2026",
    "preamble": [],
    "sections": [
      {
        "heading": "Article 1. Objet",
        "paragraphs": [
          "Cette politique précise les modalités de demande et de traitement des annulations de commandes sur ZennShop. Elle complète les conditions générales de vente et ne limite pas les droits impératifs des consommateurs."
        ]
      },
      {
        "heading": "Article 2. Demande d'annulation",
        "paragraphs": [
          "L'acheteur peut demander l'annulation depuis son espace de commande lorsque cette fonction est disponible ou auprès de [CONTACT À COMPLÉTER]. La demande mentionne la référence de commande et, si possible, son motif. Une demande doit être effectivement enregistrée avant qu'une confirmation de prise en charge puisse être affichée."
        ]
      },
      {
        "heading": "Article 3. Avant préparation ou expédition",
        "paragraphs": [
          "Une demande reçue avant la préparation ou la remise au transporteur est examinée au regard de l'état réel de la commande et des obligations applicables. Lorsqu'une annulation est acceptée, le vendeur et le service de livraison sont informés afin d'éviter une expédition inutile."
        ]
      },
      {
        "heading": "Article 4. Après expédition",
        "paragraphs": [
          "Une fois le colis expédié, la demande peut nécessiter l'arrêt du transport, un retour ou un traitement après réception. Le client est informé des options et des frais éventuellement applicables avant toute décision, sous réserve des règles impératives."
        ]
      },
      {
        "heading": "Article 5. Annulation par le vendeur",
        "paragraphs": [
          "Le vendeur informe sans délai la plateforme lorsqu'il ne peut honorer une commande, notamment en cas d'indisponibilité du produit. Une substitution de produit ou un report ne peut être imposé au client sans son accord lorsque celui-ci est requis. Les sommes dues au client sont traitées selon les conditions de remboursement."
        ]
      },
      {
        "heading": "Article 6. Paiement et restitution des sommes",
        "paragraphs": [
          "Une commande impayée peut être clôturée sans remboursement financier. Pour une commande payée, une annulation ouvrant droit à restitution donne lieu à l'ouverture d'une opération de remboursement. La décision interne d'annulation ne prouve pas que le remboursement a été effectivement exécuté par le prestataire de paiement."
        ]
      },
      {
        "heading": "Article 7. Livraison et frais",
        "paragraphs": [
          "Les conséquences sur les frais de livraison dépendent de la cause de l'annulation, du stade d'exécution et des droits applicables. Aucun frais non communiqué ou légalement injustifié ne doit être retenu."
        ]
      },
      {
        "heading": "Article 8. Suivi et contestation",
        "paragraphs": [
          "Le client doit pouvoir connaître le résultat de sa demande. En cas de désaccord, il peut présenter des observations et utiliser la procédure de gestion des réclamations et litiges."
        ]
      },
      {
        "heading": "Article 9. Contact",
        "paragraphs": [
          "Demandes et réclamations : [À COMPLÉTER]."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Canal officiel définitif pour les demandes d'annulation hors espace client",
      "Automatisation éventuelle du remboursement suite à annulation d'une commande payée",
      "Champ à compléter dans le texte source : [CONTACT À COMPLÉTER]",
      "Champ à compléter dans le texte source : [À COMPLÉTER]"
    ],
    "relatedSlugs": [
      "cgv",
      "remboursements",
      "livraison",
      "litiges"
    ]
  },
  {
    "slug": "litiges",
    "title": "Politique de gestion des réclamations et litiges",
    "shortTitle": "Litiges & réclamations",
    "category": "buyers",
    "audience": "Acheteurs, Vendeurs & Livreurs",
    "summary": "Procédure d'instruction contradictoire des désaccords, mesures conservatoires sur fonds non libérés, décisions motivées et possibilités de réexamen ou recours légal.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Politique de gestion des réclamations et litiges.docx",
    "statusLabel": "Version de préproduction — à valider avant mise en production",
    "subtitle": "Dernière mise à jour : 23 novembre 2026",
    "preamble": [],
    "sections": [
      {
        "heading": "Article 1. Objet",
        "paragraphs": [
          "Cette politique décrit les modalités de traitement des désaccords survenant à l'occasion d'une commande ou d'une livraison sur ZennShop. Elle concerne notamment les acheteurs, vendeurs et partenaires de livraison, selon leur implication."
        ]
      },
      {
        "heading": "Article 2. Réclamations recevables",
        "paragraphs": [
          "Une réclamation peut porter sur un paiement, une commande non honorée, un retard, une absence de livraison, un produit non conforme, un dommage, un retour, un remboursement ou une conduite inappropriée. Le signalement d'une fraude ou d'une atteinte à la sécurité suit également les mesures de protection adaptées."
        ]
      },
      {
        "heading": "Article 3. Dépôt et identification",
        "paragraphs": [
          "Le demandeur contacte [CONTACT À COMPLÉTER] ou utilise le canal de réclamation effectivement disponible. Il indique, si possible, la référence de commande, les faits, la date de l'incident et les justificatifs. Une référence de dossier doit être communiquée lorsqu'un système de suivi est en service."
        ]
      },
      {
        "heading": "Article 4. Accusé de réception",
        "paragraphs": [
          "La réception d'une demande est confirmée par un moyen réellement opérationnel. Cette confirmation atteste de l'enregistrement de la demande, et non de son acceptation sur le fond. Les délais de réponse annoncés doivent correspondre à la capacité réelle du service."
        ]
      },
      {
        "heading": "Article 5. Examen contradictoire",
        "paragraphs": [
          "Les informations utiles sont recueillies auprès des parties concernées. Chacune doit pouvoir présenter ses observations et, dans une mesure raisonnable, répondre aux éléments qui lui sont opposés. L'accès au dossier est limité aux personnes autorisées et aux informations nécessaires à leur rôle."
        ]
      },
      {
        "heading": "Article 6. Mesures conservatoires",
        "paragraphs": [
          "Lorsqu'un litige financier est signalé, les fonds non encore disponibles peuvent être temporairement retenus selon les conditions applicables. Une mesure conservatoire doit être proportionnée, traçable et réexaminée. Elle ne constitue pas une décision définitive sur la responsabilité."
        ]
      },
      {
        "heading": "Article 7. Décision et solutions",
        "paragraphs": [
          "La solution retenue est fondée sur les faits établis, les conditions contractuelles et les règles impératives. Elle peut prévoir une correction de livraison, un retour, un remplacement, une restitution de fonds ou le rejet motivé d'une demande insuffisamment fondée. La décision est communiquée aux parties concernées dans le respect de la confidentialité."
        ]
      },
      {
        "heading": "Article 8. Suivi financier",
        "paragraphs": [
          "Toute décision ayant une conséquence financière fait l'objet d'un suivi distinct jusqu'à sa réalisation effective. Une validation administrative ne doit pas être présentée comme un paiement ou un remboursement exécuté. Les écritures internes et les opérations du prestataire de paiement doivent être rapprochées."
        ]
      },
      {
        "heading": "Article 9. Réexamen et recours",
        "paragraphs": [
          "Une partie peut transmettre de nouveaux éléments ou contester une décision par [CONTACT À COMPLÉTER]. La recherche d'une solution amiable ne supprime pas les droits de saisir une autorité ou une juridiction compétente."
        ]
      },
      {
        "heading": "Article 10. Confidentialité et conservation",
        "paragraphs": [
          "Les dossiers sont accessibles uniquement aux personnes ayant besoin d'en connaître. Les pièces sont conservées pendant une durée justifiée par le traitement, les obligations légales et la défense des droits, selon la politique de confidentialité et le registre des traitements."
        ]
      },
      {
        "heading": "Article 11. Contact",
        "paragraphs": [
          "Service de gestion des litiges : [À COMPLÉTER]."
        ]
      },
      {
        "heading": "Article 12. Règles communes de protection et de preuve",
        "paragraphs": [
          "Les litiges liés aux commandes sont instruits selon le Règlement de protection des transactions ZennShop. Il prévoit une période initiale de protection de 48 heures après livraison vérifiée, un délai initial de réponse de 24 heures après notification valable, l'examen des preuves des deux parties, le blocage proportionné des fonds contestés et une décision motivée susceptible de réexamen."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Coordonnées définitives du service de gestion des litiges et de réexamen",
      "Confirmation des délais de réponse opérationnels selon la capacité réelle du support",
      "Champ à compléter dans le texte source : [CONTACT À COMPLÉTER]",
      "Champ à compléter dans le texte source : [À COMPLÉTER]"
    ],
    "relatedSlugs": [
      "protection-transactions",
      "remboursements",
      "cgv",
      "contrat-vendeur"
    ]
  },
  {
    "slug": "protection-transactions",
    "title": "Règlement de protection des transactions (48h)",
    "shortTitle": "Protection 48h",
    "category": "buyers",
    "audience": "Acheteurs, Vendeurs & Livreurs",
    "summary": "Mécanisme de protection des fonds pendant 48 heures après livraison vérifiée, confirmation anticipée, délai de première réponse de 24h et blocage proportionné en cas de litige.",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Règlement de protection des transactions.docx",
    "statusLabel": "Version de préproduction — à valider avant mise en production",
    "subtitle": "Version de préproduction — à valider avant mise en production",
    "preamble": [],
    "sections": [
      {
        "heading": "Article 1. Objet",
        "paragraphs": [
          "Ce règlement encadre les paiements, la livraison, la protection des fonds pendant 48 heures, les réclamations, les décisions et les remboursements des commandes passées sur ZennShop. Il s'applique aux acheteurs, vendeurs et partenaires de livraison pour les opérations les concernant."
        ]
      },
      {
        "heading": "Article 2. Paiement et fonds en attente",
        "paragraphs": [
          "Après confirmation effective du paiement par PayDunya, la part nette du vendeur est inscrite dans son portefeuille interne en « solde en attente ». Elle n'est pas immédiatement retirable. Ce portefeuille retrace les droits comptables du vendeur ; les mouvements effectifs de fonds suivent les modalités du prestataire de paiement."
        ]
      },
      {
        "heading": "Article 3. Livraison vérifiée et début des 48 heures",
        "paragraphs": [
          "Le délai de protection commence à la livraison vérifiée et horodatée, et non au paiement ni à l'expédition. Le parcours normal est simple : le livreur ou le vendeur remet le colis, le destinataire communique un code de remise, et le système conserve la date, la référence de commande et l'identité du responsable de livraison. En cas d'impossibilité d'utiliser le code, une preuve alternative peut être examinée. Un code seul n'est pas irréfutable et une déclaration unilatérale de livraison contestée ne suffit pas à établir la remise."
        ]
      },
      {
        "heading": "Article 4. Confirmation de conformité",
        "paragraphs": [
          "Après réception, l'acheteur peut confirmer explicitement la conformité du produit. Cette confirmation permet une libération anticipée des fonds, sous réserve des contrôles nécessaires et de l'absence de litige. Elle ne supprime pas les droits légaux relatifs aux défauts découverts ultérieurement."
        ]
      },
      {
        "heading": "Article 5. Libération des fonds",
        "paragraphs": [
          "À l'expiration des 48 heures, la part nette du vendeur devient éligible à la disponibilité si le paiement et la livraison sont vérifiés, qu'aucun litige ou remboursement bloquant n'est en cours et qu'aucun contrôle justifié ne s'y oppose. La libération doit être enregistrée et traçable. Le retrait demeure soumis aux conditions de portefeuille et à la confirmation effective de son exécution."
        ]
      },
      {
        "heading": "Article 6. Réclamation",
        "paragraphs": [
          "L'acheteur peut signaler un article non reçu, endommagé, incomplet, non conforme ou une autre difficulté liée à la commande. Une réclamation financièrement pertinente enregistrée pendant la période de protection entraîne le blocage des fonds concernés et l'ouverture d'un dossier."
        ]
      },
      {
        "heading": "Article 7. Première réponse en 24 heures",
        "paragraphs": [
          "Après notification valable d'un litige, chaque partie dispose de 24 heures pour fournir une première réponse. Une prolongation raisonnable peut être accordée pour obtenir des preuves. Le silence n'établit pas automatiquement une faute ; l'examen peut toutefois continuer sur la base des éléments disponibles."
        ]
      },
      {
        "heading": "Article 8. Dossier de preuves",
        "paragraphs": [
          "Selon le problème, ZennShop examine la commande, l'annonce telle qu'elle existait à l'achat, le paiement, les informations d'expédition, les preuves de remise, les échanges pertinents, les photos ou vidéos fournies et la chronologie. Les pièces sont appréciées selon leur cohérence et leur fiabilité. Seules les données nécessaires sont recueillies et accessibles aux personnes autorisées."
        ]
      },
      {
        "heading": "Article 9. Examen équitable",
        "paragraphs": [
          "L'acheteur, le vendeur et, si nécessaire, le livreur peuvent exposer leur version. Aucune partie n'a automatiquement raison. L'analyse tient compte des obligations contractuelles, des faits vérifiés et des droits légaux."
        ]
      },
      {
        "heading": "Article 10. Issues possibles",
        "paragraphs": [
          "Selon les preuves et les règles applicables, ZennShop peut proposer ou décider, dans la limite de ses pouvoirs contractuels : remboursement total ou partiel, remplacement, correction de livraison, rejet motivé d'une demande non établie, ou vérifications supplémentaires. Les droits légaux des parties restent préservés."
        ]
      },
      {
        "heading": "Article 11. Décision motivée",
        "paragraphs": [
          "Chaque décision indique la référence du dossier, les faits retenus, les preuves déterminantes, les articles applicables, la solution et ses conséquences financières, ainsi que la possibilité de demander un réexamen. Les informations confidentielles non nécessaires ne sont pas divulguées."
        ]
      },
      {
        "heading": "Article 12. Litige et blocage au-delà des 48 heures",
        "paragraphs": [
          "Un litige bloquant ouvert durant la période de protection suspend la libération des sommes concernées, même après l'expiration des 48 heures. Le blocage reste proportionné à la somme contestée et dure jusqu'à résolution ou autre issue légalement justifiée."
        ]
      },
      {
        "heading": "Article 13. Réclamations ultérieures",
        "paragraphs": [
          "Les 48 heures sont une période interne de protection financière, et non un délai d'extinction des droits du consommateur. Une réclamation ultérieure est examinée selon les droits applicables, même si les fonds ont été libérés ou retirés. Un remboursement n'est considéré comme exécuté qu'après confirmation de l'opération réelle."
        ]
      },
      {
        "heading": "Article 14. Prévention des abus",
        "paragraphs": [
          "ZennShop peut contrôler les fausses livraisons, preuves manipulées, réclamations mensongères et remboursements multiples. Une suspicion seule ne prouve pas une fraude. Toute restriction doit être motivée et proportionnée."
        ]
      },
      {
        "heading": "Article 15. Réexamen et recours",
        "paragraphs": [
          "Chaque partie peut demander un réexamen en apportant des éléments nouveaux ou en signalant une erreur. Les recours légaux devant les autorités ou juridictions compétentes restent ouverts."
        ]
      },
      {
        "heading": "Article 16. Traçabilité et confidentialité",
        "paragraphs": [
          "Les événements de commande, changements de solde, réclamations, preuves et décisions sont historisés de manière adaptée. L'accès est limité aux personnes habilitées ; la conservation suit les obligations applicables et la politique de confidentialité."
        ]
      },
      {
        "heading": "Article 17. Articulation des règles",
        "paragraphs": [
          "Ce règlement complète les CGU, CGV et politiques de livraison et de remboursement. Les dispositions légales impératives prévalent en cas de contradiction."
        ]
      }
    ],
    "annexLines": [],
    "pendingItems": [
      "Validation finale par les fondateurs de l'ensemble des règles de libération et de preuve alternative au code de remise",
      "Mise en place d'un rappel automatisé du délai de 24h pour la première réponse vendeur (actuellement géré manuellement)"
    ],
    "relatedSlugs": [
      "cgv",
      "contrat-vendeur",
      "livraison",
      "remboursements",
      "litiges",
      "commissions-retraits"
    ]
  },
  {
    "slug": "facturation-justificatifs",
    "title": "Règles de facturation et justificatifs numériques",
    "shortTitle": "Facturation & justificatifs",
    "category": "compliance",
    "audience": "Acheteurs & Vendeurs",
    "summary": "Distinction stricte entre confirmations de commande, justificatifs numériques ZennShop (paiement, retrait, remboursement) et factures fiscales normalisées (e-MECeF DGI Bénin).",
    "version": "2026-11-23-preprod",
    "updatedAt": "23 novembre 2026",
    "sourceType": "REFERENCE_DOCX",
    "sourceReference": "ZennShop _ Règles de facturation et justificatifs numériques.docx",
    "statusLabel": "Version de travail — conformité fiscale à confirmer",
    "subtitle": "Version de travail — conformité fiscale à confirmer",
    "preamble": [],
    "sections": [
      {
        "heading": "Article 1. Objet",
        "paragraphs": [
          "Le présent document distingue les confirmations de commande, les justificatifs de paiement, les factures commerciales et les éventuelles factures fiscalement normalisées. Il ne constitue pas une certification de conformité fiscale."
        ]
      },
      {
        "heading": "Article 2. Émetteur de la facture",
        "paragraphs": [
          "ZennShop agit comme plateforme de mise en relation selon le modèle contractuel retenu. Pour chaque vente, l'identité de l'émetteur légal de la facture doit être déterminée selon la nature de l'opération, les contrats et les règles fiscales applicables. Les commissions et services facturés par ZennShop aux vendeurs constituent des opérations distinctes de la vente des produits."
        ]
      },
      {
        "heading": "Article 3. Documents du parcours",
        "paragraphs": [
          "Une confirmation de commande atteste de l'enregistrement d'une commande ; elle ne prouve pas son paiement. Un reçu de paiement confirme une opération effectivement validée par le prestataire. Une facture doit comporter les mentions et formalités requises par le droit applicable. Un PDF au design ZennShop ne devient pas automatiquement une facture fiscalement conforme."
        ]
      },
      {
        "heading": "Article 4. Modèle personnalisable",
        "paragraphs": [
          "ZennShop peut créer son propre modèle numérique avec logo, identifiant unique, date, vendeur, acheteur, articles, quantités, prix, frais, taxes applicables, total et statut de paiement. Les champs fiscaux obligatoires seront ajoutés selon les exigences vérifiées. La présentation graphique peut être personnalisée sans altérer les mentions obligatoires."
        ]
      },
      {
        "heading": "Article 5. Numérotation et intégrité",
        "paragraphs": [
          "Chaque document doit posséder un identifiant unique et être lié à la commande et à son opération de paiement. Les factures définitives ne doivent pas être réécrites silencieusement ; les corrections passent par les documents rectificatifs exigés par la réglementation. Les accès et modifications sont tracés."
        ]
      },
      {
        "heading": "Article 6. Statuts",
        "paragraphs": [
          "Les statuts « commande créée », « paiement en attente », « payé », « remboursé partiellement » et « remboursé » ne doivent pas être confondus. Un remboursement approuvé mais non exécuté ne doit pas être présenté comme une restitution effective."
        ]
      },
      {
        "heading": "Article 7. Marketplace et fiscalité",
        "paragraphs": [
          "Les fondateurs doivent décider qui vend juridiquement les produits et qui facture les services de plateforme. Les obligations fiscales du vendeur et celles de ZennShop sont distinguées. Le traitement des frais de livraison et des commissions doit être documenté."
        ]
      },
      {
        "heading": "Article 8. e-MECeF",
        "paragraphs": [
          "Avant de présenter un document comme facture normalisée, ZennShop doit vérifier les règles applicables auprès de la DGI du Bénin, les possibilités d'émission via e-MECeF et, le cas échéant, les exigences d'homologation ou d'intégration du logiciel. Les coûts éventuels ne sont pas présumés et doivent être confirmés."
        ]
      },
      {
        "heading": "Article 9. Conservation et accès",
        "paragraphs": [
          "Les factures et justificatifs sont accessibles aux personnes habilitées, conservés pendant les durées légales applicables et protégés contre les modifications non autorisées. Les informations personnelles non nécessaires ne doivent pas être exposées."
        ]
      },
      {
        "heading": "Article 10. Déploiement",
        "paragraphs": [
          "La génération de PDF peut être développée indépendamment. Son activation comme système de facturation fiscale est conditionnée à la vérification juridique, fiscale et technique. Aucun paiement réel ni déclaration de conformité n'est présumé par ce document."
        ]
      }
    ],
    "annexLines": [
      "DÉCISIONS À VALIDER : émetteur légal de la facture ; type de justificatif remis au client ; facturation des commissions vendeurs ; mentions fiscales ; intégration e-MECeF ; correction et avoirs ; conservation ; responsabilités."
    ],
    "pendingItems": [
      "Confirmation juridique de l'émetteur légal des factures de vente et de la facturation des commissions vendeurs",
      "Vérification officielle auprès de la DGI du Bénin des obligations et de l'intégration éventuelle e-MECeF",
      "Définition des mentions fiscales obligatoires et de la procédure d'avoirs rectificatifs"
    ],
    "relatedSlugs": [
      "cgv",
      "commissions-retraits",
      "remboursements",
      "mentions-legales"
    ]
  }
];

export const LEGAL_DOCUMENTS_MAP: Record<string, LegalDocument> = Object.fromEntries(
  LEGAL_DOCUMENTS.map((doc) => [doc.slug, doc]),
);

export function getLegalDocument(slug: string): LegalDocument | undefined {
  return LEGAL_DOCUMENTS_MAP[slug];
}

export function getAcceptancePayload(slugs: string[]): Array<{ slug: string; version: string }> {
  return slugs
    .map((slug) => LEGAL_DOCUMENTS_MAP[slug])
    .filter((doc): doc is LegalDocument => Boolean(doc))
    .map((doc) => ({ slug: doc.slug, version: doc.version }));
}

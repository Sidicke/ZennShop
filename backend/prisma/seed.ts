/**
 * Seed de démonstration — ZennShop
 * ============================================================================
 *
 * Ce script remplit la base `zennshop` avec :
 *
 *   1. Les comptes de démonstration (rôles ADMIN, VENDEUR, CLIENT).
 *   2. Les 4 boutiques « vitrine » attendues par le front
 *      (aziz-tech, sahel-mode, dakar-bio, cotonou-wax) avec leur catalogue,
 *      leurs catégories, leurs marques, leurs variantes et leurs avis.
 *   3. Les 3 boutiques de test du scénario vendeur (starter / business).
 *   4. Un volume de données de charge calqué sur la base de production
 *      historique : 387 utilisateurs, 270 boutiques, 625 commandes,
 *      97 conversations, 229 messages, 14 avis, 12 zones de livraison.
 *
 * Le volume est produit par un générateur pseudo-aléatoire **déterministe**
 * (graine 20261129) : deux exécutions donnent exactement la même base.
 *
 * Lancement :
 *   npm run prisma:seed        (ou : npx prisma db seed)
 *
 * ⚠️  Le script RÉINITIALISE les tables de démonstration (commandes,
 *     conversations, avis, produits, abonnements, journal admin…). Ne jamais
 *     le lancer sur une base qui contient des données réelles.
 *
 * ⚠️  Tous les identifiants utilisent le domaine `@zennshop.test` : aucune
 *     donnée personnelle n'est stockée dans le dépôt.
 */

import {
  PrismaClient,
  Prisma,
  Role,
  UserStatus,
  BoutiqueStatus,
  VerificationStatus,
  OrderStatus,
  PaymentMethod,
  MessageSender,
  ModerationTargetType,
  ModerationStatus,
  SubscriptionStatus,
  VerificationDocumentType,
  WithdrawalStatus,
  KycDossierStatus,
  KycSellerType,
  ShopCertificationStatus,
  AttributeDataType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { generateProcessEvents } from './tracking-seed';
import { rebuildAuditTimeline } from './audit-seed';
import { generateTraffic } from './traffic-seed';

const prisma = new PrismaClient();

/* ===========================================================================
 * 1. Utilitaires — génération déterministe
 * ========================================================================= */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rnd = mulberry32(20261129);
const randInt = (min: number, max: number): number => min + Math.floor(rnd() * (max - min + 1));
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)];
const randDate = (start: Date, end: Date): Date =>
  new Date(start.getTime() + rnd() * (end.getTime() - start.getTime()));

function shuffle<T>(arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Construit une liste de `n` valeurs réparties selon des poids. */
function spread<T>(pairs: Array<[T, number]>): T[] {
  const out: T[] = [];
  for (const [value, n] of pairs) for (let i = 0; i < n; i++) out.push(value);
  return out;
}

const hash = (plain: string) => bcrypt.hash(plain, 10);

/* ===========================================================================
 * 2. Catalogue de démonstration
 * ========================================================================= */

type VariantSeed = { name: string; value: string; priceDelta?: number };

type ProductSeed = {
  name: string;
  slug: string;
  description: string;
  price: number;
  oldPrice?: number;
  stock: number;
  sku: string;
  category: string;
  brand?: string;
  featured?: boolean;
  image: string;
  variants?: VariantSeed[];
};

type BoutiqueSeed = {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  city: string;
  country: string;
  phone: string;
  email: string;
  status: BoutiqueStatus;
  verification: VerificationStatus;
  plan: string;
  ownerEmail: string;
  coverImage: string;
  logoImage?: string;
  categories: Array<{ name: string; slug: string }>;
  brands: Array<{ name: string; slug: string }>;
  products: ProductSeed[];
};

const B = BoutiqueStatus;
const V = VerificationStatus;

const BOUTIQUES: BoutiqueSeed[] = [
  /* ---------------------------------------------------------------- Aziz Tech */
  {
    name: 'Aziz Tech',
    slug: 'aziz-tech',
    tagline: "L'essentiel de l'électronique & des smartphones",
    description:
      "Spécialiste de la tech à Abidjan : smartphones, accessoires, audio et gadgets garantis.",
    city: 'Abidjan',
    country: "Côte d'Ivoire",
    phone: '+225 07 08 09 10 11',
    email: 'contact@aziz-tech.zennshop.test',
    status: B.ACTIVE,
    verification: V.VERIFIED,
    plan: 'business',
    ownerEmail: 'business@zennshop.test',
    coverImage: '/assets/scenes/ambiance-tech.jpg',
    logoImage: '/assets/boutique/logo.png',
    categories: [
      { name: 'Téléphone', slug: 'telephone' },
      { name: 'Audio', slug: 'audio' },
      { name: 'Accessoires', slug: 'accessoires' },
    ],
    brands: [
      { name: 'Samsung', slug: 'samsung' },
      { name: 'Apple', slug: 'apple' },
      { name: 'Anker', slug: 'anker' },
      { name: 'Xiaomi', slug: 'xiaomi' },
    ],
    products: [
      {
        name: 'Smartphone Pro',
        slug: 'smartphone-pro',
        description:
          'Un smartphone performant au design soigné : grand écran, double caméra et batterie qui tient toute la journée.',
        price: 350000,
        stock: 12,
        sku: 'AZT-SP-001',
        category: 'telephone',
        brand: 'samsung',
        featured: true,
        image: '/assets/boutique/smartphone-pro.jpg',
        variants: [
          { name: 'Couleur', value: 'Noir' },
          { name: 'Couleur', value: 'Argent' },
          { name: 'Couleur', value: 'Or' },
        ],
      },
      {
        name: 'Galaxy S23 Ultra',
        slug: 'galaxy-s23-ultra',
        description:
          'Photo, vidéo et puissance : le flagship Samsung avec stylet S Pen et écran adaptatif 120 Hz.',
        price: 525000,
        oldPrice: 575000,
        stock: 7,
        sku: 'AZT-SP-002',
        category: 'telephone',
        brand: 'samsung',
        featured: true,
        image: '/assets/boutique/smartphone-pro.jpg',
        variants: [
          { name: 'Couleur', value: 'Noir' },
          { name: 'Couleur', value: 'Titane' },
        ],
      },
      {
        name: 'Écouteurs Sans Fil',
        slug: 'ecouteurs-sans-fil',
        description:
          'Des écouteurs Bluetooth légers avec réduction de bruit, parfaits pour la musique et les appels.',
        price: 45000,
        stock: 8,
        sku: 'AZT-EC-002',
        category: 'audio',
        brand: 'apple',
        featured: true,
        image: '/assets/boutique/ecouteurs.jpg',
        variants: [
          { name: 'Couleur', value: 'Noir' },
          { name: 'Couleur', value: 'Blanc' },
          { name: 'Couleur', value: 'Bleu' },
        ],
      },
      {
        name: 'Casque Bluetooth ANC',
        slug: 'casque-bluetooth-anc',
        description:
          'Réduction de bruit active, 40 h d’autonomie et Cousinet mousse pour les sessions longues.',
        price: 68000,
        stock: 15,
        sku: 'AZT-EC-003',
        category: 'audio',
        brand: 'apple',
        image: '/assets/boutique/ecouteurs.jpg',
        variants: [
          { name: 'Couleur', value: 'Noir' },
          { name: 'Couleur', value: 'Beige' },
        ],
      },
      {
        name: 'Powerbank 20 000 mAh',
        slug: 'powerbank-20000',
        description:
          'Une batterie externe puissante pour recharger vos appareils plusieurs fois, où que vous soyez.',
        price: 25000,
        stock: 20,
        sku: 'AZT-PB-003',
        category: 'accessoires',
        brand: 'anker',
        featured: true,
        image: '/assets/boutique/powerbank.jpg',
        variants: [
          { name: 'Couleur', value: 'Noir' },
          { name: 'Couleur', value: 'Blanc' },
        ],
      },
      {
        name: 'Chargeur Rapide 65W',
        slug: 'chargeur-rapide-65w',
        description:
          'Charge GaN 65 W : un bloc compact qui recharge smartphone, tablette et PC portable.',
        price: 18000,
        stock: 30,
        sku: 'AZT-AC-004',
        category: 'accessoires',
        brand: 'anker',
        image: '/assets/boutique/powerbank.jpg',
      },
      {
        name: 'Montre Connectée',
        slug: 'montre-connectee',
        description:
          'GPS, suivi cardiaque et 14 jours d’autonomie dans un boîtier acier élégant.',
        price: 75000,
        stock: 10,
        sku: 'AZT-MC-005',
        category: 'accessoires',
        brand: 'xiaomi',
        image: '/assets/boutique/montre.jpg',
        variants: [
          { name: 'Couleur', value: 'Noir' },
          { name: 'Couleur', value: 'Or' },
        ],
      },
      {
        name: 'Tablette 10 pouces',
        slug: 'tablette-10-pouces',
        description:
          'Écran 2K, 6 Go de RAM et stylet inclus : la tablette idéale pour travailler ou regarder.',
        price: 210000,
        stock: 6,
        sku: 'AZT-TB-006',
        category: 'telephone',
        brand: 'xiaomi',
        image: '/assets/boutique/tablette.jpg',
        variants: [
          { name: 'Couleur', value: 'Gris' },
          { name: 'Couleur', value: 'Argent' },
        ],
      },
    ],
  },

  /* --------------------------------------------------- Sahel Élégance & Mode */
  {
    name: 'Sahel Élégance & Mode',
    slug: 'sahel-mode',
    tagline: 'Prêt-à-porter & haute couture africaine',
    description:
      'Créations raffinées en wax, soie et bazin riche. Confection sur-mesure et prêt-à-porter.',
    city: 'Dakar',
    country: 'Sénégal',
    phone: '+221 77 10 20 30 40',
    email: 'contact@sahel-mode.zennshop.test',
    status: B.ACTIVE,
    verification: V.VERIFIED,
    plan: 'business',
    ownerEmail: 'business@zennshop.test',
    coverImage: '/assets/scenes/ambiance-tissus.jpg',
    categories: [
      { name: 'Mode & Vêtements', slug: 'mode' },
      { name: 'Accessoires', slug: 'accessoires' },
    ],
    brands: [
      { name: 'Sahel Couture', slug: 'sahel-couture' },
      { name: 'Artisans du Faso', slug: 'artisans-du-faso' },
    ],
    products: [
      {
        name: 'Ensemble Boubou Soie & Broderie',
        slug: 'ensemble-boubou-soie-broderie',
        description:
          'Magnifique boubou traditionnel en soie brodé à la main par nos maîtres tailleurs.',
        price: 95000,
        oldPrice: 120000,
        stock: 5,
        sku: 'SHL-BB-001',
        category: 'mode',
        brand: 'sahel-couture',
        featured: true,
        image: '/assets/produits/tissus.jpg',
      },
      {
        name: 'Grand Boubou Brodé Mali',
        slug: 'grand-boubou-brode-mali',
        description:
          'Coupe ample, velours de Haute couture et broderie au fil d’or. Pièce unique sur commande.',
        price: 110000,
        stock: 4,
        sku: 'SHL-BB-002',
        category: 'mode',
        brand: 'sahel-couture',
        image: '/assets/produits/tissus.jpg',
        variants: [
          { name: 'Taille', value: 'M' },
          { name: 'Taille', value: 'L' },
          { name: 'Taille', value: 'XL' },
        ],
      },
      {
        name: 'Robe Wax Plissée',
        slug: 'robe-wax-plissee',
        description: 'Robe midi plissée, doublure coton et fermeture éclair invisible.',
        price: 42000,
        stock: 12,
        sku: 'SHL-RB-003',
        category: 'mode',
        brand: 'sahel-couture',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Kaftan Sénégalais Soie',
        slug: 'kaftan-senegalais-soie',
        description: 'Kaftan long en soie écrue, finitions cousues main, porté en mariage.',
        price: 88000,
        stock: 6,
        sku: 'SHL-KF-004',
        category: 'mode',
        brand: 'artisans-du-faso',
        image: '/assets/produits/tissus.jpg',
      },
      {
        name: 'Chemisier Pagne Fantaisie',
        slug: 'chemisier-pagne-fantaisie',
        description: 'Chemisier fluid en pagne wax, manches longues retroussables.',
        price: 27000,
        stock: 14,
        sku: 'SHL-CH-005',
        category: 'mode',
        brand: 'sahel-couture',
        image: '/assets/produits/mode2.jpg',
        variants: [
          { name: 'Taille', value: 'S' },
          { name: 'Taille', value: 'M' },
          { name: 'Taille', value: 'L' },
        ],
      },
      {
        name: 'Jupe Courte Wax',
        slug: 'jupe-courte-wax',
        description: 'Jupe droite longueur genou, doublure intégrale, fermoir métal doré.',
        price: 19000,
        stock: 18,
        sku: 'SHL-JP-006',
        category: 'mode',
        brand: 'sahel-couture',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Ensemble Pagne Wax Mariage',
        slug: 'ensemble-pagne-wax-mariage',
        description: 'Ensemble deux pièces assorti, pagne wax premium et accessoires assortis.',
        price: 65000,
        stock: 9,
        sku: 'SHL-EP-007',
        category: 'mode',
        brand: 'artisans-du-faso',
        image: '/assets/produits/tissus.jpg',
      },
      {
        name: 'Veste Blazer Brodée',
        slug: 'veste-blazer-brodee',
        description: 'Veste structurée en bazin riche, broderie ton sur ton sur les manches.',
        price: 72000,
        stock: 7,
        sku: 'SHL-VB-008',
        category: 'mode',
        brand: 'sahel-couture',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Sac à Main Cuir & Pagne Wax',
        slug: 'sac-a-main-cuir-pagne-wax',
        description: 'Sac artisanal combinant cuir véritable et touches de wax traditionnel coloré.',
        price: 35000,
        stock: 9,
        sku: 'SHL-AC-009',
        category: 'accessoires',
        brand: 'artisans-du-faso',
        featured: true,
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Foulard en Soie',
        slug: 'foulard-en-soie',
        description: 'Carré de soie imprimé main, 90 × 90 cm, tombé impeccable.',
        price: 15000,
        stock: 20,
        sku: 'SHL-AC-010',
        category: 'accessoires',
        brand: 'sahel-couture',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Bijoux Dorés Perles',
        slug: 'bijoux-dores-perles',
        description: 'Parure dorée dorée à l’or fin avec perles nacrées.',
        price: 22000,
        stock: 16,
        sku: 'SHL-AC-011',
        category: 'accessoires',
        brand: 'artisans-du-faso',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Sandales Cuir Python',
        slug: 'sandales-cuir-python',
        description: 'Sandales en cuir tanné main, semelle cousue, finition python.',
        price: 33000,
        stock: 11,
        sku: 'SHL-AC-012',
        category: 'accessoires',
        brand: 'artisans-du-faso',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Écharpe Wax H_double',
        slug: 'echarpe-wax-h-double',
        description: 'Écharpe longue en wax doublée, à porter près du corps ou drapée.',
        price: 12000,
        stock: 25,
        sku: 'SHL-AC-013',
        category: 'accessoires',
        brand: 'sahel-couture',
        image: '/assets/produits/tissus.jpg',
      },
      {
        name: 'Cravate Pagne',
        slug: 'cravate-pagne',
        description: 'Cravate en pagne wax, doublure satin, motif exclusif.',
        price: 9000,
        stock: 30,
        sku: 'SHL-AC-014',
        category: 'accessoires',
        brand: 'sahel-couture',
        image: '/assets/produits/mode2.jpg',
      },
    ],
  },

  /* ---------------------------------------------------- Dakar Bio Cosmétiques */
  {
    name: 'Dakar Bio Cosmétiques',
    slug: 'dakar-bio',
    tagline: 'Soins 100% naturels et certifiés bio',
    description:
      'Beurres de karité purs, huiles de baobab et cosmétiques capillaires naturels faits main.',
    city: 'Dakar',
    country: 'Sénégal',
    phone: '+221 77 50 60 70 80',
    email: 'contact@dakar-bio.zennshop.test',
    status: B.ACTIVE,
    verification: V.VERIFIED,
    plan: 'starter',
    ownerEmail: 'business@zennshop.test',
    coverImage: '/assets/scenes/ambiance-beaute.jpg',
    categories: [{ name: 'Beauté & Soins', slug: 'beaute' }],
    brands: [{ name: 'Karité Nature', slug: 'karite-nature' }],
    products: [
      {
        name: 'Huile Pure de Baobab & Karité',
        slug: 'huile-pure-baobab-karite',
        description:
          'Soin hydratant intense pour peaux sèches et cheveux bouclés, première pression à froid.',
        price: 15000,
        stock: 22,
        sku: 'DKR-HU-001',
        category: 'beaute',
        brand: 'karite-nature',
        featured: true,
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Beurre de Karité Pur 200g',
        slug: 'beurre-karite-pur-200g',
        description: 'Karité non raffiné, pressedé à froid, hydratant corps et cheveux.',
        price: 8500,
        stock: 40,
        sku: 'DKR-BK-002',
        category: 'beaute',
        brand: 'karite-nature',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: "Gel d'Aloe Vera Naturel",
        slug: 'gel-aloe-vera-naturel',
        description: 'Aloe vera 100 % bio, effet apaisant immédiat sur les peaux sensibles.',
        price: 6000,
        stock: 35,
        sku: 'DKR-AL-003',
        category: 'beaute',
        brand: 'karite-nature',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Shampoing Karité & Amande',
        slug: 'shampoing-karite-amande',
        description: 'Shampoing sans sulfate à la mousse onctueuse, 250 ml.',
        price: 9500,
        stock: 28,
        sku: 'DKR-SH-004',
        category: 'beaute',
        brand: 'karite-nature',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Savon Noir Africain',
        slug: 'savon-noir-africain',
        description: 'Savon traditionnel noir de Bergame, purification douce.',
        price: 3500,
        stock: 60,
        sku: 'DKR-SN-005',
        category: 'beaute',
        brand: 'karite-nature',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Baume à Barbe Baobab',
        slug: 'baume-a-barbe-baobab',
        description: 'Baume nourrissant pour barbe, cire de karité et huile de baobab.',
        price: 7500,
        stock: 18,
        sku: 'DKR-BB-006',
        category: 'beaute',
        brand: 'karite-nature',
        image: '/assets/produits/karite.jpg',
      },
    ],
  },

  /* --------------------------------------------------------- Wax & Co Cotonou */
  {
    name: 'Wax & Co Cotonou',
    slug: 'cotonou-wax',
    tagline: 'Tissus Wax Hollandais et créations modernes',
    description: 'Grand choix de pagnes wax authentiques, sacs et accessoires cousus main.',
    city: 'Cotonou',
    country: 'Bénin',
    phone: '+229 97 12 34 56',
    email: 'contact@cotonou-wax.zennshop.test',
    status: B.PENDING,
    verification: V.PENDING,
    plan: 'starter',
    ownerEmail: 'business@zennshop.test',
    coverImage: '/assets/produits/wax.jpg',
    categories: [
      { name: 'Tissus Wax', slug: 'tissus' },
      { name: 'Accessoires', slug: 'accessoires' },
    ],
    brands: [{ name: 'Wax & Co', slug: 'wax-and-co' }],
    products: [
      {
        name: 'Tissu Wax Premium (6 yards)',
        slug: 'tissu-wax-premium-6-yards',
        description: 'Six yards de wax hollandais premium, teinture grand teint.',
        price: 28000,
        stock: 18,
        sku: 'WXC-TX-001',
        category: 'tissus',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Wax Hollandais 10 yards',
        slug: 'wax-hollandais-10-yards',
        description: 'Grand format pour la confection de tenues sur mesure.',
        price: 45000,
        stock: 12,
        sku: 'WXC-TX-002',
        category: 'tissus',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Vlisco 6 yards',
        slug: 'vlisco-6-yards',
        description: 'Vlisco des Netherlands, motif saturé et tombé fluide.',
        price: 38000,
        stock: 9,
        sku: 'WXC-TX-003',
        category: 'tissus',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Uniwax 5 yards',
        slug: 'uniwax-5-yards',
        description: 'Uniwax classique, coton léger ideal pour l’été.',
        price: 32000,
        stock: 14,
        sku: 'WXC-TX-004',
        category: 'tissus',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Tissu Bazin Riche',
        slug: 'tissu-bazin-riche',
        description: 'Bazin brodé, idéal pour les occasions cérémonielles.',
        price: 52000,
        stock: 6,
        sku: 'WXC-TX-005',
        category: 'tissus',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Wax Impression Petit',
        slug: 'wax-impression-petit',
        description: 'Petit format 3 yards, parfait pour accessoires et head tie.',
        price: 12000,
        stock: 25,
        sku: 'WXC-TX-006',
        category: 'tissus',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Sac à Main Cuir & Pagne Wax',
        slug: 'sac-a-main-cuir-pagne-wax',
        description: 'Sac artisanal combinant cuir véritable et touches de wax traditionnel coloré.',
        price: 35000,
        stock: 9,
        sku: 'WXC-AC-007',
        category: 'accessoires',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Sac Cabas Wax',
        slug: 'sac-cabas-wax',
        description: 'Cabas en wax doublé, grande capacité pour les courses.',
        price: 15000,
        stock: 22,
        sku: 'WXC-AC-008',
        category: 'accessoires',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Pagne Wax Enfant 3 yards',
        slug: 'pagne-wax-enfant-3-yards',
        description: 'Format enfant, couleurs vives et coton doux.',
        price: 9000,
        stock: 30,
        sku: 'WXC-AC-009',
        category: 'accessoires',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Chapeau Pagne',
        slug: 'chapeau-pagne',
        description: 'Chapeau Bucket en wax, doublure coton.',
        price: 11000,
        stock: 16,
        sku: 'WXC-AC-010',
        category: 'accessoires',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Ceinture Cuir Artisanale',
        slug: 'ceinture-cuir-artisanale',
        description: 'Ceinture en cuir pleine fleur, boucle laiton gravée.',
        price: 13000,
        stock: 19,
        sku: 'WXC-AC-011',
        category: 'accessoires',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Écharpe Wax',
        slug: 'echarpe-wax',
        description: 'Écharpe légère en wax, portée homme ou femme.',
        price: 9500,
        stock: 24,
        sku: 'WXC-AC-012',
        category: 'accessoires',
        brand: 'wax-and-co',
        image: '/assets/produits/wax.jpg',
      },
    ],
  },

  /* ------------------------------------------------ Boutique du compte Starter */
  {
    name: 'Thomas Mode Africaine',
    slug: 'thomas-mode-africaine',
    tagline: 'La mode africaine à votre portée',
    description: 'Boutique spécialisée en vêtements et accessoires africains authentiques.',
    city: 'Abidjan',
    country: "Côte d'Ivoire",
    phone: '+225 01 11 22 33 44',
    email: 'starter@zennshop.test',
    status: B.ACTIVE,
    verification: V.VERIFIED,
    plan: 'starter',
    ownerEmail: 'starter@zennshop.test',
    coverImage: '/assets/scenes/ambiance-tissus.jpg',
    categories: [{ name: 'Mode & Vêtements', slug: 'mode' }],
    brands: [{ name: 'Thomas Mode', slug: 'thomas-mode' }],
    products: [
      {
        name: 'Chemise Lin Blanc',
        slug: 'chemise-lin-blanc',
        description: 'Chemise en lin lavé, coupe droite, idéale en saison chaude.',
        price: 18000,
        stock: 22,
        sku: 'THM-CH-001',
        category: 'mode',
        brand: 'thomas-mode',
        image: '/assets/produits/mode2.jpg',
        variants: [
          { name: 'Taille', value: 'M' },
          { name: 'Taille', value: 'L' },
        ],
      },
      {
        name: 'Pantalon Wax Kaki',
        slug: 'pantalon-wax-kaki',
        description: 'Pantalon coupe droite en wax kaki, taille élastiquée.',
        price: 16000,
        stock: 26,
        sku: 'THM-PA-002',
        category: 'mode',
        brand: 'thomas-mode',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Veste Saharienne',
        slug: 'veste-saharienne',
        description: 'Veste légère en coton, poches plaquées, Hormone saharienne.',
        price: 34000,
        stock: 11,
        sku: 'THM-VE-003',
        category: 'mode',
        brand: 'thomas-mode',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Sandales Hommes Cuir',
        slug: 'sandalles-hommes-cuir',
        description: 'Sandales en cuir véritable, semelle cousue main.',
        price: 21000,
        stock: 19,
        sku: 'THM-SA-004',
        category: 'mode',
        brand: 'thomas-mode',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Sac À Dos Canvas',
        slug: 'sac-a-dos-canvas',
        description: 'Sac à dos en toile de coton renforcée, 20 litres.',
        price: 19000,
        stock: 31,
        sku: 'THM-SA-005',
        category: 'mode',
        brand: 'thomas-mode',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Polo Pagne Brodé',
        slug: 'polo-pagne-brode',
        description: 'Polo en pagne brodé au col, finitions cousues main.',
        price: 14500,
        stock: 28,
        sku: 'THM-PO-006',
        category: 'mode',
        brand: 'thomas-mode',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Casquette Brodée',
        slug: 'casquette-brodee',
        description: 'Casquette 6 panneaux, logo brodé, réglable à l’arrière.',
        price: 7500,
        stock: 40,
        sku: 'THM-CA-007',
        category: 'mode',
        brand: 'thomas-mode',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Ceinture Woven',
        slug: 'ceinture-woven',
        description: 'Ceinture tressée en fil coloré, boucle métal.',
        price: 6000,
        stock: 47,
        sku: 'THM-CE-008',
        category: 'mode',
        brand: 'thomas-mode',
        image: '/assets/produits/mode2.jpg',
      },
    ],
  },

  /* ----------------------------------------------- Boutique du compte Business 1 */
  {
    name: 'Aminata Beauté Dakar',
    slug: 'aminata-beaute-dakar',
    tagline: 'Cosmétiques naturels 100% africains',
    description:
      'Produits de beauté naturels issus du savoir-faire africain : karité, huile de baobab, savons artisanaux.',
    city: 'Dakar',
    country: 'Sénégal',
    phone: '+221 77 88 99 00',
    email: 'business@zennshop.test',
    status: B.ACTIVE,
    verification: V.VERIFIED,
    plan: 'business',
    ownerEmail: 'business@zennshop.test',
    coverImage: '/assets/scenes/ambiance-beaute.jpg',
    categories: [{ name: 'Beauté & Soins', slug: 'beaute' }],
    brands: [{ name: 'Aminata Care', slug: 'aminata-care' }],
    products: [
      {
        name: 'Savon de Karité & Amande',
        slug: 'savon-karite-amande',
        description: 'Savon surgras à la mousse onctueuse, 150 g.',
        price: 5000,
        stock: 55,
        sku: 'AMD-SV-001',
        category: 'beaute',
        brand: 'aminata-care',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Huile de Baobab 50ml',
        slug: 'huile-baobab-50ml',
        description: 'Huile pure pressée à froid, 50 ml, pour le visage et les cheveux.',
        price: 7000,
        stock: 44,
        sku: 'AMD-HU-002',
        category: 'beaute',
        brand: 'aminata-care',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Beurre de Karité Brut 250g',
        slug: 'beurre-karite-brut-250g',
        description: 'Beurre de karité non raffiné, pureté 100 %.',
        price: 9500,
        stock: 38,
        sku: 'AMD-BK-003',
        category: 'beaute',
        brand: 'aminata-care',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Crème Cheveux Riz & Amande',
        slug: 'creme-cheveux-riz-amande',
        description: 'Crème démêlante pour cheveux bouclés, 200 ml.',
        price: 8000,
        stock: 41,
        sku: 'AMD-CR-004',
        category: 'beaute',
        brand: 'aminata-care',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Baume Lèvres Karité Miel',
        slug: 'baume-levres-karite-miel',
        description: 'Baume lèvres nourrissant au karité et miel du terroir.',
        price: 3000,
        stock: 72,
        sku: 'AMD-BL-005',
        category: 'beaute',
        brand: 'aminata-care',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Poudre de Rhassoul Naturelle',
        slug: 'poudre-rhassoul-naturelle',
        description: 'Argile verte du Maroc pour cheveux et corps, 150 g.',
        price: 5500,
        stock: 36,
        sku: 'AMD-PR-006',
        category: 'beaute',
        brand: 'aminata-care',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Savon exfoliant Karité & Café',
        slug: 'savon-exfoliant-karite-cafe',
        description: 'Savon exfoliant au café d’Afrique de l’Ouest, 120 g.',
        price: 4500,
        stock: 49,
        sku: 'AMD-SE-007',
        category: 'beaute',
        brand: 'aminata-care',
        image: '/assets/produits/karite.jpg',
      },
      {
        name: 'Huile de Coco Vierge 250ml',
        slug: 'huile-coco-vierge-250ml',
        description: 'Huile de coco non raffinée, usage capillaire et corporel.',
        price: 6500,
        stock: 33,
        sku: 'AMD-HC-008',
        category: 'beaute',
        brand: 'aminata-care',
        image: '/assets/produits/karite.jpg',
      },
    ],
  },

  /* ----------------------------------------------- Boutique du compte Business 2 */
  {
    name: 'Aminata Mode Sénégal',
    slug: 'aminata-mode-senegal',
    tagline: 'Prêt-à-porter et bazin brodé',
    description:
      'Collection de vêtements en wax, bazin et tissu africain pour femmes et hommes.',
    city: 'Dakar',
    country: 'Sénégal',
    phone: '+221 77 88 99 00',
    email: 'business@zennshop.test',
    status: B.ACTIVE,
    verification: V.NONE,
    plan: 'business',
    ownerEmail: 'business@zennshop.test',
    coverImage: '/assets/scenes/ambiance-tissus.jpg',
    categories: [{ name: 'Mode & Vêtements', slug: 'mode' }],
    brands: [{ name: 'Aminata Style', slug: 'aminata-style' }],
    products: [
      {
        name: 'Boubou Wax Moderne',
        slug: 'boubou-wax-moderne',
        description: 'Coupe droite revisitée, tissu wax léger et souple.',
        price: 38000,
        stock: 17,
        sku: 'AMS-BO-001',
        category: 'mode',
        brand: 'aminata-style',
        image: '/assets/produits/tissus.jpg',
      },
      {
        name: 'Tunique Bazin Brodée',
        slug: 'tunique-bazin-brodee',
        description: 'Tunique 3/4 en bazin brodé, doublure coton.',
        price: 42000,
        stock: 13,
        sku: 'AMS-TU-002',
        category: 'mode',
        brand: 'aminata-style',
        image: '/assets/produits/tissus.jpg',
      },
      {
        name: 'Pagne Ceinturé wax',
        slug: 'pagne-ceinture-wax',
        description: 'Pagne 6 yards avec ceinture assortie, prêt à porter.',
        price: 26000,
        stock: 24,
        sku: 'AMS-PA-003',
        category: 'mode',
        brand: 'aminata-style',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Ensemble Jupe & Top Wax',
        slug: 'ensemble-jupe-top-wax',
        description: 'Ensemble deux pièces coordonné, tissu wax léger.',
        price: 31000,
        stock: 21,
        sku: 'AMS-EN-004',
        category: 'mode',
        brand: 'aminata-style',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Robe Longue Imprimée',
        slug: 'robe-longue-imprimee',
        description: 'Robe longue imprimée, coupe fluide et col V.',
        price: 29000,
        stock: 19,
        sku: 'AMS-RO-005',
        category: 'mode',
        brand: 'aminata-style',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Boléro Wax Court',
        slug: 'bolero-wax-court',
        description: 'Boléro léger à porter sur une robe ou une tunique.',
        price: 18000,
        stock: 27,
        sku: 'AMS-BO-006',
        category: 'mode',
        brand: 'aminata-style',
        image: '/assets/produits/wax.jpg',
      },
      {
        name: 'Chemise Brodée Homme',
        slug: 'chemise-brodee-homme',
        description: 'Chemise homme en bazin avec broderie au col.',
        price: 33000,
        stock: 16,
        sku: 'AMS-CH-007',
        category: 'mode',
        brand: 'aminata-style',
        image: '/assets/produits/mode2.jpg',
      },
      {
        name: 'Foulard Bazin Imprimé',
        slug: 'foulard-bazin-imprime',
        description: 'Foulard carré en bazin imprimé, 70 × 70 cm.',
        price: 8500,
        stock: 38,
        sku: 'AMS-FO-008',
        category: 'mode',
        brand: 'aminata-style',
        image: '/assets/produits/tissus.jpg',
      },
    ],
  },
];

/* ===========================================================================
 * 3. Volume de données de charge (calqué sur l'historique de production)
 * ========================================================================= */

const TARGET = {
  admins: 2,
  sellers: 231,
  clients: 154,
  boutiques: 270,
  boutiquesActive: 47,
  boutiquesWithProducts: 47,
  orders: 625,
  orderItems: 602,
  conversations: 97,
  messages: 229,
  reviews: 14,
  plans: 3,
  subscriptions: 4,
  adminLogs: 3,
  moderationReports: 3,
  deliveryZones: 12,
} as const;

const ORDER_STATUS_POOL: Array<[OrderStatus, number]> = [
  [OrderStatus.CANCELLED, 316],
  [OrderStatus.PENDING, 201],
  [OrderStatus.SHIPPING, 49],
  [OrderStatus.DELIVERED, 38],
  [OrderStatus.WHATSAPP_CONFIRMED, 21],
];

const PAYMENT_METHOD_POOL: Array<[PaymentMethod, number]> = [
  [PaymentMethod.MOBILE_MONEY, 434],
  [PaymentMethod.WHATSAPP_DIRECT, 123],
  [PaymentMethod.CASH_ON_DELIVERY, 68],
];

const ORDER_DATE_START = new Date('2026-08-04T08:00:00.000Z');
const ORDER_DATE_END = new Date('2026-11-28T21:00:00.000Z');

/**
 * Fenêtre d'inscription des comptes : sans `createdAt` explicite, Prisma
 * date chaque compte à « maintenant » et le KPI « Nouveaux (30 j) » affiche
 * 100 % de la plateforme (donc plus aucun signal).
 */
const USER_DATE_START = new Date('2026-06-01T00:00:00.000Z');
const USER_DATE_END = new Date('2026-11-25T00:00:00.000Z');

/** Dates d'inscription des comptes de démonstration (ils ne sont pas « nouveaux »). */
const DEMO_ACCOUNT_DATES = {
  admin: new Date('2026-06-01T00:00:00.000Z'),
  starter: new Date('2026-07-01T00:00:00.000Z'),
  business: new Date('2026-07-15T00:00:00.000Z'),
  client: new Date('2026-09-10T00:00:00.000Z'),
};

const CITIES = [
  { city: 'Abidjan', country: "Côte d'Ivoire" },
  { city: 'Dakar', country: 'Sénégal' },
  { city: 'Cotonou', country: 'Bénin' },
  { city: 'Bamako', country: 'Mali' },
  { city: 'Ouagadougou', country: 'Burkina Faso' },
  { city: 'Douala', country: 'Cameroun' },
  { city: 'Lomé', country: 'Togo' },
  { city: 'Conakry', country: 'Guinée' },
];

const FIRST_NAMES = [
  'Aminata', 'Fatou', 'Mariam', 'Kadiatou', 'Nadia', 'Awa', 'Bintou', 'Adjoua',
  'Salif', 'Koffi', 'Jean-Marc', 'Yao', 'Ibrahim', 'Moussa', 'Abdoulaye', 'Cheikh',
  'Abdoul', 'Seydou', 'Mamadou', 'Ousmane', 'Rodrigue', 'Emmanuel', 'Serge', 'Patrick',
];
const LAST_NAMES = [
  'Traoré', 'Diallo', 'Koné', 'Cissé', 'Touré', 'Diop', 'Sow', 'Bah',
  'Ndiaye', 'Sarr', 'Kouassi', 'Koffi', 'Mensah', 'Zoro', 'Dosso', 'Sylla',
];

const BOUTIQUE_THEMES = [
  // `cat` = identifiant technique (slugs de produits), `display` = libellé
  // affiché. Les deux doivent rester cohérents avec les catégories des
  // boutiques vitrine, sinon la liste « Catalogue & catégories » de
  // /admin/settings affiche en double « Mode & Vêtements » et « mode ».
  { cat: 'mode', name: 'Mode', display: 'Mode & Vêtements', brand: 'Style' },
  { cat: 'beaute', name: 'Beauté', display: 'Beauté & Soins', brand: 'Care' },
  { cat: 'tech', name: 'High-Tech', display: 'High-Tech', brand: 'Tech' },
  { cat: 'tissus', name: 'Tissus', display: 'Tissus Wax', brand: 'Wax' },
  { cat: 'artisanat', name: 'Artisanat', display: 'Artisanat', brand: 'Art' },
];

/* ===========================================================================
 * 1 bis. Métadonnées — registre d'attributs et schémas par catégorie
 * ---------------------------------------------------------------------------
 * Le registre est la source de vérité du système de gestion des
 * métadonnées : chaque attribut y est décrit une fois (clé, type, options,
 * contraintes), puis rattaché aux catégories de plateforme qui l'attendent.
 * ========================================================================= */

/** Libellés lisibles des catégories de plateforme (par slug de catégorie). */
const PLATFORM_CATEGORY_NAMES: Record<string, string> = {
  telephone: 'Téléphones',
  audio: 'Audio',
  accessoires: 'Accessoires',
  mode: 'Mode & Vêtements',
  beaute: 'Beauté & Soins',
  tech: 'High-Tech',
  tissus: 'Tissus Wax',
  artisanat: 'Artisanat',
};

/** Valeurs possibles d'un attribut : [identifiant technique, libellé]. */
const ATTRIBUTE_OPTIONS: Record<string, Array<[string, string]>> = {
  couleur: [
    ['noir', 'Noir'],
    ['blanc', 'Blanc'],
    ['rouge', 'Rouge'],
    ['bleu', 'Bleu'],
    ['vert', 'Vert'],
    ['jaune', 'Jaune'],
    ['rose', 'Rose'],
    ['gris', 'Gris'],
    ['marron', 'Marron'],
    ['beige', 'Beige'],
    ['multicolore', 'Multicolore'],
    ['argente', 'Argenté'],
    ['dore', 'Doré'],
  ],
  taille: [
    ['xs', 'XS'],
    ['s', 'S'],
    ['m', 'M'],
    ['l', 'L'],
    ['xl', 'XL'],
    ['xxl', 'XXL'],
    ['36', '36'],
    ['38', '38'],
    ['40', '40'],
    ['42', '42'],
    ['44', '44'],
    ['46', '46'],
    ['48', '48'],
    ['unique', 'Taille unique'],
  ],
  etat: [
    ['neuf', 'Neuf'],
    ['comme-neuf', 'Comme neuf'],
    ['bon-etat', 'Bon état'],
    ['etat-correct', 'État correct'],
  ],
  alimentation: [
    ['usb-c', 'USB-C'],
    ['micro-usb', 'Micro-USB'],
    ['sans-fil', 'Sans fil'],
    ['secteur-220v', 'Secteur 220 V'],
    ['solaire', 'Solaire'],
    ['pile', 'Pile'],
  ],
};

/** Le registre des attributs de la plateforme. */
const METADATA_REGISTRY: Array<{
  key: string;
  label: string;
  description: string;
  dataType: AttributeDataType;
  unit?: string;
  isFilterable?: boolean;
  isSearchable?: boolean;
  isVariantAxis?: boolean;
  displayOrder: number;
}> = [
  {
    key: 'couleur',
    label: 'Couleur',
    description: 'Couleur dominante du produit.',
    dataType: AttributeDataType.ENUM,
    isFilterable: true,
    isSearchable: true,
    isVariantAxis: true,
    displayOrder: 1,
  },
  {
    key: 'taille',
    label: 'Taille',
    description: 'Taille disponible (vêtements) ou format (accessoires).',
    dataType: AttributeDataType.ENUM,
    isFilterable: true,
    isSearchable: true,
    isVariantAxis: true,
    displayOrder: 2,
  },
  {
    key: 'matiere',
    label: 'Matière',
    description: 'Composition ou matière principale du produit.',
    dataType: AttributeDataType.TEXT,
    isFilterable: true,
    isSearchable: true,
    displayOrder: 3,
  },
  {
    key: 'poids',
    label: 'Poids',
    description: 'Poids du produit ou de son emballage.',
    dataType: AttributeDataType.NUMBER,
    unit: 'g',
    isFilterable: true,
    displayOrder: 4,
  },
  {
    key: 'dimensions',
    label: 'Dimensions',
    description: 'Dimensions du produit (largeur × hauteur × profondeur).',
    dataType: AttributeDataType.TEXT,
    displayOrder: 5,
  },
  {
    key: 'garantie',
    label: 'Garantie',
    description: 'Durée de garantie constructeur.',
    dataType: AttributeDataType.NUMBER,
    unit: 'mois',
    isFilterable: true,
    displayOrder: 6,
  },
  {
    key: 'etat',
    label: 'État',
    description: 'État de l’article proposé à la vente.',
    dataType: AttributeDataType.ENUM,
    isFilterable: true,
    displayOrder: 7,
  },
  {
    key: 'capacite',
    label: 'Contenance',
    description: 'Contenance ou capacité du produit.',
    dataType: AttributeDataType.NUMBER,
    unit: 'mL',
    isFilterable: true,
    displayOrder: 8,
  },
  {
    key: 'stockage',
    label: 'Stockage',
    description: 'Capacité de stockage interne.',
    dataType: AttributeDataType.NUMBER,
    unit: 'Go',
    isFilterable: true,
    displayOrder: 9,
  },
  {
    key: 'connectivite',
    label: 'Connectivité',
    description: 'Technologies de connexion prises en charge.',
    dataType: AttributeDataType.TEXT,
    isSearchable: true,
    displayOrder: 10,
  },
  {
    key: 'alimentation',
    label: 'Alimentation',
    description: 'Type d’alimentation ou de recharge.',
    dataType: AttributeDataType.ENUM,
    isFilterable: true,
    displayOrder: 11,
  },
  {
    key: 'date_expiration',
    label: 'Date d’expiration',
    description: 'Date limite de consommation (cosmétique, alimentaire).',
    dataType: AttributeDataType.DATE,
    displayOrder: 12,
  },
];

/**
 * Schéma attendu par chaque catégorie de plateforme : liste d'attributs
 * et caractère obligatoire. C'est ce schéma qui pilote le formulaire
 * vendeur et la fiche technique publique.
 */
const METADATA_CATEGORY_SCHEMAS: Record<string, Array<{ key: string; isRequired?: boolean }>> = {
  telephone: [
    { key: 'stockage' },
    { key: 'couleur' },
    { key: 'connectivite' },
    { key: 'garantie', isRequired: true },
    { key: 'alimentation' },
  ],
  audio: [
    { key: 'couleur' },
    { key: 'connectivite' },
    { key: 'garantie', isRequired: true },
    { key: 'alimentation' },
  ],
  accessoires: [
    { key: 'matiere' },
    { key: 'couleur' },
    { key: 'dimensions' },
  ],
  mode: [
    { key: 'taille', isRequired: true },
    { key: 'matiere' },
    { key: 'couleur' },
    { key: 'etat' },
  ],
  beaute: [
    { key: 'matiere' },
    { key: 'capacite' },
    { key: 'poids' },
    { key: 'date_expiration' },
  ],
  tech: [
    { key: 'couleur' },
    { key: 'connectivite' },
    { key: 'stockage' },
    { key: 'garantie' },
    { key: 'alimentation' },
  ],
  tissus: [
    { key: 'matiere', isRequired: true },
    { key: 'dimensions' },
    { key: 'poids' },
    { key: 'couleur' },
  ],
  artisanat: [
    { key: 'matiere' },
    { key: 'poids' },
    { key: 'dimensions' },
    { key: 'couleur' },
  ],
};

/** Matières plausibles par univers (pour la valeur « Matière »). */
const SEED_MATIERES: Record<string, string[]> = {
  mode: ['Coton', 'Lin', 'Wax', 'Soie'],
  beaute: ['Beurre de karité', 'Baobab', 'Aloe vera', 'Savon noir'],
  tissus: ['Coton wax', 'Bazin', 'Kente', 'Pagne traditionnelle'],
  artisanat: ['Terre cuite', 'Bois massif', 'Fibre de palme', 'Cuir tanné'],
  accessoires: ['Cuir', 'Polyester recyclé', 'Coton', 'Métal'],
  tech: ['Plastique ABS', 'Aluminium', 'Verre trempé', 'Silicone'],
  telephone: ['Verre trempé', 'Aluminium', 'Plastique ABS', 'Titane'],
  audio: ['Plastique ABS', 'Aluminium', 'Cuir', 'Mousse mémoire'],
};

/**
 * Valeur de démonstration d'un attribut, déterministe (index du produit).
 * Retourne la valeur à stocker ET sa forme affichée.
 */
function buildSeedAttributeValue(
  key: string,
  categorySlug: string,
  index: number,
  optionIds: string[],
): { optionId?: string; text?: string; number?: number; display: string } | null {
  // Attributs à liste fermée : on pioche dans les valeurs possibles
  const closed = ATTRIBUTE_OPTIONS[key];
  if (closed) {
    const [, label] = closed[index % closed.length];
    const optionId = optionIds.length ? optionIds[index % optionIds.length] : undefined;
    return { optionId, display: label };
  }

  switch (key) {
    case 'matiere': {
      const pool = SEED_MATIERES[categorySlug] ?? ['Standard'];
      const text = pool[index % pool.length];
      return { text, display: text };
    }
    case 'poids': {
      const number = 100 + (index % 9) * 50;
      return { number, display: `${number} g` };
    }
    case 'dimensions': {
      const text = `${20 + (index % 10)} × ${30 + (index % 15)} × ${10 + (index % 8)} cm`;
      return { text, display: text };
    }
    case 'garantie': {
      const number = [6, 12, 24][index % 3];
      return { number, display: `${number} mois` };
    }
    case 'capacite': {
      const number = [50, 100, 200, 250][index % 4];
      return { number, display: `${number} mL` };
    }
    case 'stockage': {
      const number = [64, 128, 256, 512][index % 4];
      return { number, display: `${number} Go` };
    }
    case 'connectivite': {
      const text = 'Bluetooth 5.3, Wi-Fi 802.11ac';
      return { text, display: text };
    }
    case 'date_expiration': {
      const text = '2027-06-30';
      return { text, display: text };
    }
    default:
      return null;
  }
}

/** Noms de produits réalistes par univers, pour les boutiques de remplissage. */
const THEME_PRODUCTS: Record<string, string[]> = {
  mode: [
    'Robe Wax Plissée',
    'Chemise Brodée Homme',
    'Ensemble Boubou Traditionnel',
    'Jupe Longue Imprimée',
    'Tunique en Lin Naturel',
  ],
  beaute: [
    'Beurre de Karité Pur 200g',
    'Huile de Baobab 100ml',
    'Savon Noir Africain',
    'Crème Cheveux Karité & Amande',
    'Baume à Barbe Baobab',
  ],
  tech: [
    'Écouteurs Bluetooth sans fil',
    'Chargeur Rapide 65W GaN',
    'Powerbank 20 000 mAh',
    'Montre Connectée GPS',
    'Câble USB-C tressé 2m',
  ],
  tissus: [
    'Tissu Wax 6 yards',
    'Wax Hollandais 10 yards',
    'Tissu Bazin Riche brodé',
    'Pagne Wax Enfant 3 yards',
    'Vlisco 5 yards',
  ],
  artisanat: [
    'Panier Tressé Main',
    'Vase en Terre Cuite',
    'Plateau en Bois Massif',
    'Corbeille Tressée Naturelle',
    'Poterie Peinte à la Main',
  ],
};

const CONVERSATION_OPENERS = [
  'Bonjour, le produit est-il toujours disponible ?',
  'Bonjour, quel est le dernier prix pour ce modèle ?',
  'Bonjour, livraison possible à {city} ?',
  'Bonjour, je voudrais commander deux articles, c’est possible ?',
  'Bonjour, les frais de livraison sont combien ?',
  'Bonjour, vous.Acceptez le paiement par mobile money ?',
  'Bonjour, quand est-ce que la commande peut partir ?',
  'Bonjour, la photo correspond bien au produit ?',
];

const SELLER_REPLIES = [
  'Bonjour, oui c’est toujours en stock. Je peux préparer la commande.',
  'Bonjour, le prix est ferme pour le moment. Livraison 48h.',
  'Bonjour, oui on livre à {city}. Le colis part demain matin.',
  'Bonjour, je peux en mettre deux en stock pour vous.',
  'Bonjour, 1500 FCFA pour la livraison en zone urbaine.',
  'Bonjour, on accepte Orange Money, Wave et MTN MoMo.',
  'Bonjour, je vous envoie une photo de la pièce en main.',
];

const REASONS_CANCEL = [
  'Client injoignable',
  'Commande annulée par le client',
  'Stock indisponible',
  'Adresse de livraison incorrecte',
  'Paiement non reçu',
];

const REVIEW_TEXTS = [
  'Excellent rapport qualité-prix, livraison rapide.',
  'Très bon produit, la qualité est au rendez-vous.',
  'Conforme à la description, je recommande.',
  'Livraison un peu longue mais le vendeur est réactif.',
  'Superbe finition, je reviendrai.',
  'Produit correct pour le prix.',
  'Le colis est arrivé en un jour, très bien emballé.',
  'Très satisfait de mon achat.',
];

/* ===========================================================================
 * 4. Seed
 * ========================================================================= */

async function main() {
  console.log('🌱 Seed de démonstration ZennShop…\n');

  /* ---------------------------------------------------------------- 4.1
   * Nettoyage : on repart d'un état de démonstration reproductible.
   * ---------------------------------------------------------------- */
  console.log('🧹 Réinitialisation des tables de démonstration…');
  await prisma.message.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.orderItem.deleteMany();
  // Les justificatifs sont IMMUABLES (piste d'audit, cf. migration
  // 20261123190000) : la réinitialisation de démonstration suspend les
  // triggers le temps du nettoyage puis les rétablit — quoi qu'il arrive.
  if ((await prisma.receipt.count()) > 0) {
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "Receipt" DISABLE TRIGGER receipt_no_update_delete',
    );
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "Receipt" DISABLE TRIGGER receipt_no_truncate',
    );
    try {
      await prisma.receipt.deleteMany();
    } finally {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "Receipt" ENABLE TRIGGER receipt_no_update_delete',
      );
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "Receipt" ENABLE TRIGGER receipt_no_truncate',
      );
    }
  }
  await prisma.order.deleteMany();
  await prisma.review.deleteMany();
  await prisma.adminNote.deleteMany();
  await prisma.adminLog.deleteMany();
  await prisma.moderationReport.deleteMany();
  await prisma.withdrawalRequest.deleteMany();
  await prisma.verificationDocument.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.kycDossier.deleteMany();
  await prisma.shopCertificationDossier.deleteMany();
  // Métadonnées : valeurs et journal d'abord (référence aux produits), puis
  // le registre et les schémas rattachés aux catégories de boutique.
  await prisma.productAttribute.deleteMany();
  await prisma.productChangeLog.deleteMany();
  await prisma.categoryAttribute.deleteMany();
  await prisma.attributeOption.deleteMany();
  await prisma.attributeDefinition.deleteMany();
  await prisma.processEvent.deleteMany();
  await prisma.product.deleteMany();
  await prisma.variant.deleteMany();
  await prisma.brand.deleteMany();
  await prisma.category.deleteMany();
  await prisma.deliveryZone.deleteMany();

  /* ---------------------------------------------------------------- 4.2
   * Comptes de démonstration
   * ---------------------------------------------------------------- */
  console.log('\n👤 Comptes de démonstration…');
  const [adminPassword, starterPassword, businessPassword, clientPassword] =
    await Promise.all([
      hash('Admin2004'),
      hash('starter1234'),
      hash('business1234'),
      hash('client1234'),
    ]);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@zennshop.test' },
    update: { password: adminPassword, name: 'Admin ZennShop', role: Role.ADMIN, createdAt: DEMO_ACCOUNT_DATES.admin },
    create: {
      email: 'admin@zennshop.test',
      password: adminPassword,
      name: 'Admin ZennShop',
      phone: '+225 01 00 00 00 01',
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      createdAt: DEMO_ACCOUNT_DATES.admin,
    },
  });

  const starter = await prisma.user.upsert({
    where: { email: 'starter@zennshop.test' },
    update: { password: starterPassword, name: 'Thomas Dubois', role: Role.VENDEUR, createdAt: DEMO_ACCOUNT_DATES.starter },
    create: {
      email: 'starter@zennshop.test',
      password: starterPassword,
      name: 'Thomas Dubois',
      phone: '+225 01 11 22 33 44',
      role: Role.VENDEUR,
      status: UserStatus.ACTIVE,
      createdAt: DEMO_ACCOUNT_DATES.starter,
    },
  });

  const business = await prisma.user.upsert({
    where: { email: 'business@zennshop.test' },
    update: {
      password: businessPassword,
      name: 'Aminata Traoré',
      role: Role.VENDEUR,
      createdAt: DEMO_ACCOUNT_DATES.business,
    },
    create: {
      email: 'business@zennshop.test',
      password: businessPassword,
      name: 'Aminata Traoré',
      phone: '+221 77 88 99 00',
      role: Role.VENDEUR,
      status: UserStatus.ACTIVE,
      createdAt: DEMO_ACCOUNT_DATES.business,
    },
  });

  const client = await prisma.user.upsert({
    where: { email: 'client@zennshop.test' },
    update: { password: clientPassword, name: 'Kadiatou Diallo', role: Role.CLIENT, createdAt: DEMO_ACCOUNT_DATES.client },
    create: {
      email: 'client@zennshop.test',
      password: clientPassword,
      name: 'Kadiatou Diallo',
      phone: '+225 07 55 44 33 22',
      role: Role.CLIENT,
      status: UserStatus.ACTIVE,
      createdAt: DEMO_ACCOUNT_DATES.client,
    },
  });

  console.log('   ✅ admin@zennshop.test / Admin2004 (ADMIN)');
  console.log('   ✅ starter@zennshop.test / starter1234 (VENDEUR)');
  console.log('   ✅ business@zennshop.test / business1234 (VENDEUR)');
  console.log('   ✅ client@zennshop.test / client1234 (CLIENT)');

  /* ---------------------------------------------------------------- 4.3
   * Plans d'abonnement
   * ---------------------------------------------------------------- */
  console.log('\n💳 Plans d\'abonnement…');
  const plans = [
    {
      slug: 'starter',
      name: 'Starter',
      description: 'Pour démarrer : catalogue, commandes et support standard.',
      price: 0,
      sortOrder: 1,
      features: [
        { label: 'Catalogue illimité', included: true },
        { label: 'Commandes', included: true },
        { label: 'Support prioritaire', included: false },
      ],
      limits: { products: 50, boutiques: 1, commissionRate: 5 },
    },
    {
      slug: 'pro',
      name: 'Pro',
      description: 'Pour grandir : fonctionnalités avancées et support prioritaire.',
      price: 15000,
      sortOrder: 2,
      features: [
        { label: 'Catalogue illimité', included: true },
        { label: 'Commandes', included: true },
        { label: 'Support prioritaire', included: true },
      ],
      limits: { products: 0, boutiques: 3, commissionRate: 3 },
    },
    {
      slug: 'business',
      name: 'Business',
      description: 'Pour les boutiques à fort volume : multi-boutiques et API.',
      price: 45000,
      sortOrder: 3,
      features: [
        { label: 'Catalogue illimité', included: true },
        { label: 'Commandes', included: true },
        { label: 'Support prioritaire', included: true },
      ],
      limits: { products: 0, boutiques: 10, commissionRate: 2 },
    },
  ];

  const planBySlug = new Map<string, string>();
  for (const p of plans) {
    const row = await prisma.plan.upsert({
      where: { slug: p.slug },
      update: {
        name: p.name,
        description: p.description,
        price: p.price,
        features: p.features as unknown as Prisma.InputJsonValue,
        limits: p.limits as unknown as Prisma.InputJsonValue,
      },
      create: {
        slug: p.slug,
        name: p.name,
        description: p.description,
        price: p.price,
        interval: 'month',
        isDefault: p.slug === 'starter',
        sortOrder: p.sortOrder,
        features: p.features as unknown as Prisma.InputJsonValue,
        limits: p.limits as unknown as Prisma.InputJsonValue,
      },
    });
    planBySlug.set(p.slug, row.id);
  }
  console.log('   ✅ plans :', plans.map((p) => p.slug).join(', '));

  /* ---------------------------------------------------------------- 4.4
   * Boutiques de démonstration + catalogue
   * ---------------------------------------------------------------- */
  console.log('\n🏪 Boutiques de démonstration…');
  const boutiqueIds: string[] = [];
  const boutiqueOwnerMap = new Map<string, string>();
  const productIdsByBoutique = new Map<string, string[]>();

  for (const [demoIndex, seed] of BOUTIQUES.entries()) {
    const owner =
      seed.ownerEmail === 'starter@zennshop.test'
        ? starter
        : seed.ownerEmail === 'business@zennshop.test'
          ? business
          : admin;

    // Les boutiques de démonstration sont les plus anciennes : elles ouvrent
    // donc l'annuaire public (tri par createdAt croissant).
    const demoCreatedAt = new Date(
      Date.UTC(2026, 3, 1 + demoIndex, 9, 0, 0),
    );

    const boutique = await prisma.boutique.upsert({
      where: { slug: seed.slug },
      update: {
        name: seed.name,
        tagline: seed.tagline,
        description: seed.description,
        status: seed.status,
        verificationStatus: seed.verification,
        plan: seed.plan,
        email: seed.email,
        phone: seed.phone,
        city: seed.city,
        country: seed.country,
        coverImage: seed.coverImage,
        logoImage: seed.logoImage,
        ownerId: owner.id,
        createdAt: demoCreatedAt,
      },
      create: {
        name: seed.name,
        slug: seed.slug,
        tagline: seed.tagline,
        description: seed.description,
        status: seed.status,
        verificationStatus: seed.verification,
        plan: seed.plan,
        email: seed.email,
        phone: seed.phone,
        city: seed.city,
        country: seed.country,
        coverImage: seed.coverImage,
        logoImage: seed.logoImage,
        createdAt: demoCreatedAt,
        deliveryShortLabel: 'Livraison 48h',
        deliveryNote: `Livraison en 48h à ${seed.city} et dans toute la région.`,
        warrantyNote: 'Retours acceptés sous 7 jours.',
        paymentNote: 'Paiement Mobile Money ou à la livraison.',
        deliveryPacks: [
          { id: 'standard', name: 'Standard', price: 1500, description: 'Livraison en 48h.' },
          { id: 'express', name: 'Express', price: 3500, description: 'Le jour même.', badge: 'Rapide' },
        ],
        ownerId: owner.id,
      },
    });
    boutiqueIds.push(boutique.id);
    boutiqueOwnerMap.set(boutique.id, owner.id);

    /* Catégories */
    const categoryBySlug = new Map<string, string>();
    for (const cat of seed.categories) {
      const row = await prisma.category.upsert({
        where: { boutiqueId_slug: { boutiqueId: boutique.id, slug: cat.slug } },
        update: { name: cat.name },
        create: {
          name: cat.name,
          slug: cat.slug,
          boutiqueId: boutique.id,
        },
      });
      categoryBySlug.set(cat.slug, row.id);
    }

    /* Marques */
    const brandBySlug = new Map<string, string>();
    for (const brand of seed.brands) {
      const row = await prisma.brand.upsert({
        where: { boutiqueId_slug: { boutiqueId: boutique.id, slug: brand.slug } },
        update: { name: brand.name },
        create: {
          name: brand.name,
          slug: brand.slug,
          boutiqueId: boutique.id,
        },
      });
      brandBySlug.set(brand.slug, row.id);
    }

    /* Produits + variantes */
    const productIds: string[] = [];
    for (const prod of seed.products) {
      const row = await prisma.product.create({
        data: {
          name: prod.name,
          slug: prod.slug,
          description: prod.description,
          price: prod.price,
          oldPrice: prod.oldPrice ?? null,
          currency: 'XOF',
          stock: prod.stock,
          sku: prod.sku,
          isFeatured: prod.featured ?? false,
          isActive: true,
          images: [prod.image],
          boutiqueId: boutique.id,
          categoryId: categoryBySlug.get(prod.category) ?? null,
          brandId: prod.brand ? (brandBySlug.get(prod.brand) ?? null) : null,
        },
      });
      productIds.push(row.id);

      for (const variant of prod.variants ?? []) {
        await prisma.variant.create({
          data: {
            productId: row.id,
            name: variant.name,
            value: variant.value,
            priceDelta: variant.priceDelta ?? null,
            stock: prod.stock,
          },
        });
      }
    }
    productIdsByBoutique.set(boutique.id, productIds);

    console.log(`   ✅ ${seed.name} (${seed.slug}) — ${seed.products.length} produits`);
  }

  /* ---------------------------------------------------------------- 4.5
   * Volume : utilisateurs, boutiques, commandes
   * ---------------------------------------------------------------- */
  console.log('\n📦 Génération du volume de démonstration…');

  const allProducts = await prisma.product.findMany({
    select: { id: true, name: true, price: true, boutiqueId: true, stock: true },
  });
  const productByBoutique = new Map<string, typeof allProducts>();
  for (const p of allProducts) {
    const list = productByBoutique.get(p.boutiqueId) ?? [];
    list.push(p);
    productByBoutique.set(p.boutiqueId, list);
  }

  /* -- Utilisateurs générés ------------------------------------------------ */
  const generatedUsers: Array<{ id: string; role: Role }> = [];

  // Vendeurs
  for (let i = 1; i <= TARGET.sellers - 2; i++) {
    const email = `seed-vendeur-${String(i).padStart(4, '0')}@zennshop.test`;
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 7) % LAST_NAMES.length];
    const place = CITIES[i % CITIES.length];
    const createdAt = randDate(USER_DATE_START, USER_DATE_END);
    const user = await prisma.user.upsert({
      where: { email },
      update: { name: `${first} ${last}`, role: Role.VENDEUR, createdAt },
      create: {
        email,
        password: await hash('Vendeur2004'),
        name: `${first} ${last}`,
        phone: `+225 ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))}`,
        role: Role.VENDEUR,
        status: i % 37 === 0 ? UserStatus.BLOCKED : UserStatus.ACTIVE,
        defaultCity: place.city,
        createdAt,
      },
    });
    generatedUsers.push({ id: user.id, role: Role.VENDEUR });
  }

  // Clients
  for (let i = 1; i <= TARGET.clients - 1; i++) {
    const email = `seed-client-${String(i).padStart(4, '0')}@zennshop.test`;
    const first = FIRST_NAMES[(i * 3) % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 11) % LAST_NAMES.length];
    const place = CITIES[(i * 5) % CITIES.length];
    const createdAt = randDate(USER_DATE_START, USER_DATE_END);
    const user = await prisma.user.upsert({
      where: { email },
      update: { name: `${first} ${last}`, role: Role.CLIENT, createdAt },
      create: {
        email,
        password: await hash('Client2004'),
        name: `${first} ${last}`,
        phone: `+221 ${String(randInt(70, 89))} ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))}`,
        role: Role.CLIENT,
        status: i % 53 === 0 ? UserStatus.BLOCKED : UserStatus.ACTIVE,
        defaultCity: place.city,
        defaultPaymentMethod: pick([
          PaymentMethod.MOBILE_MONEY,
          PaymentMethod.CASH_ON_DELIVERY,
          PaymentMethod.WHATSAPP_DIRECT,
        ]),
        createdAt,
      },
    });
    generatedUsers.push({ id: user.id, role: Role.CLIENT });
  }

  // Second administrateur (historique : 2 comptes ADMIN)
  const secondAdminCreatedAt = randDate(USER_DATE_START, USER_DATE_END);
  const secondAdmin = await prisma.user.upsert({
    where: { email: 'seed-admin-0001@zennshop.test' },
    update: { role: Role.ADMIN, createdAt: secondAdminCreatedAt },
    create: {
      email: 'seed-admin-0001@zennshop.test',
      password: await hash('Admin2004'),
      name: 'Superviseur ZennShop',
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      createdAt: secondAdminCreatedAt,
    },
  });
  generatedUsers.push({ id: secondAdmin.id, role: Role.ADMIN });

  console.log(`   ✅ ${generatedUsers.length} utilisateurs générés`);

  /**
   * `updatedAt` est géré par Prisma (@updatedAt) : il vaut « maintenant » pour
   * tous les comptes, ce qui rend « Récemment actifs » et « dernière activité »
   * inutilisables. On le répartit sur la période qui suit l'inscription.
   */
  await prisma.$executeRaw`
    UPDATE "User"
    SET "updatedAt" = "createdAt" + (random() * (now() - "createdAt") * 0.9)
    WHERE email LIKE 'seed-%@zennshop.test'
  `;

  /* -- Boutiques générées -------------------------------------------------- */
  const sellers = generatedUsers.filter((u) => u.role === Role.VENDEUR);
  const clients = generatedUsers.filter((u) => u.role === Role.CLIENT);
  const demoBoutiqueCount = BOUTIQUES.length;
  // Les boutiques de démonstration déjà ACTIVE sont comptées à part.
  const demoActiveCount = BOUTIQUES.filter((b) => b.status === BoutiqueStatus.ACTIVE).length;

  const generatedBoutiqueIds: string[] = [];
  const activeGeneratedBoutiqueIds: string[] = [];
  for (let i = 1; i <= TARGET.boutiques - demoBoutiqueCount; i++) {
    const theme = BOUTIQUE_THEMES[i % BOUTIQUE_THEMES.length];
    const place = CITIES[(i * 3) % CITIES.length];
    const owner = sellers[i % sellers.length];
    const isActive = i <= TARGET.boutiquesActive - demoActiveCount;
    const slug = `seed-boutique-${String(i).padStart(4, '0')}`;
    const name = `${theme.name} ${LAST_NAMES[(i * 13) % LAST_NAMES.length]} ${i}`;

    const boutique = await prisma.boutique.upsert({
      where: { slug },
      update: { status: isActive ? BoutiqueStatus.ACTIVE : BoutiqueStatus.PENDING },
      create: {
        name,
        slug,
        tagline: `${theme.name} — produits de qualité au meilleur prix`,
        description: `Boutique de démonstration : ${theme.name.toLowerCase()} avec livraison dans toute la sous-région.`,
        status: isActive ? BoutiqueStatus.ACTIVE : BoutiqueStatus.PENDING,
        verificationStatus: isActive ? VerificationStatus.VERIFIED : VerificationStatus.NONE,
        plan: pick(['starter', 'starter', 'starter', 'pro', 'business']),
        email: `contact-${slug}@zennshop.test`,
        phone: `+225 ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))}`,
        city: place.city,
        country: place.country,
        ownerId: owner.id,
        createdAt: randDate(new Date('2026-06-01T00:00:00.000Z'), new Date('2026-11-01T00:00:00.000Z')),
      },
    });
    generatedBoutiqueIds.push(boutique.id);
    boutiqueOwnerMap.set(boutique.id, owner.id);
    if (isActive) activeGeneratedBoutiqueIds.push(boutique.id);
  }

  // Les boutiques ACTIVE générées reçoivent un petit catalogue : l'annuaire
  // public ne doit pas exposer de boutiques vides.
  const boutiquesWithProducts = [...boutiqueIds, ...activeGeneratedBoutiqueIds];

  for (const boutiqueId of activeGeneratedBoutiqueIds) {
    const theme =
      BOUTIQUE_THEMES[generatedBoutiqueIds.indexOf(boutiqueId) % BOUTIQUE_THEMES.length];
    const category = await prisma.category.create({
      data: {
        name: theme.display,
        // Slug de PLATEFORME (identique pour toutes les boutiques de la même
        // univers) : le catalogue global filtre par slug, un slug unique par
        // boutique rendrait la catégorie inaccessible depuis /categorie/[slug].
        slug: theme.cat,
        boutiqueId,
      },
    });
    const brand = await prisma.brand.create({
      data: {
        name: `${theme.brand} ${boutiqueId.slice(-4)}`,
        slug: `${theme.brand.toLowerCase()}-${boutiqueId.slice(-6)}`,
        boutiqueId,
      },
    });
    const itemCount = 2 + (generatedBoutiqueIds.indexOf(boutiqueId) % 3); // 2 à 4 produits
    const pool = THEME_PRODUCTS[theme.cat] ?? THEME_PRODUCTS.artisanat;
    for (let p = 1; p <= itemCount; p++) {
      const productName = pool[(generatedBoutiqueIds.indexOf(boutiqueId) + p) % pool.length];
      await prisma.product.create({
        data: {
          name: productName,
          slug: `seed-produit-${boutiqueId.slice(-6)}-${p}`,
          description: `${productName} — ${theme.name.toLowerCase()} sélectionné par notre vendeur, disponible immédiatement.`,
          price: randInt(5, 120) * 1000,
          currency: 'XOF',
          stock: randInt(3, 40),
          sku: `SEED-${boutiqueId.slice(-6).toUpperCase()}-${p}`,
          images: ['/assets/produits/mode2.jpg'],
          boutiqueId,
          categoryId: category.id,
          brandId: brand.id,
        },
      });
    }
  }

  console.log(`   ✅ ${generatedBoutiqueIds.length} boutiques générées`);

  /* ---------------------------------------------------------------- 4.5 bis
   * Métadonnées — registre, schémas par catégorie de boutique, valeurs, journal
   * ---------------------------------------------------------------- */
  console.log('\n🧬 Registre des métadonnées & schémas par catégorie…');

  // 1. Catégories de boutique : chacune garde SES propres catégories. Le
  //    marketplace regroupe les boutiques par slug de catégorie
  //    (cf. ProductsService.findPublicCategories) : c'est ce regroupement qui
  //    fait apparaître les univers dans le catalogue global, sans que la
  //    plateforme impose une taxonomie.
  const allCategories = await prisma.category.findMany({
    select: { id: true, slug: true, name: true, boutiqueId: true },
  });
  const categoriesBySlug = new Map<string, Array<{ id: string; name: string }>>();
  for (const cat of allCategories) {
    const list = categoriesBySlug.get(cat.slug) ?? [];
    list.push({ id: cat.id, name: cat.name });
    categoriesBySlug.set(cat.slug, list);
  }
  console.log(`   ✅ ${categoriesBySlug.size} univers de catalogue (${allCategories.length} catégories de boutique)`);

  // 2. Registre des attributs (définitions + valeurs possibles)
  const attributeByKey = new Map<string, string>();
  const optionIdsByKey = new Map<string, string[]>();
  for (const def of METADATA_REGISTRY) {
    const pairs = ATTRIBUTE_OPTIONS[def.key] ?? [];
    const row = await prisma.attributeDefinition.create({
      data: {
        key: def.key,
        label: def.label,
        description: def.description,
        dataType: def.dataType,
        unit: def.unit ?? null,
        isRequired: false,
        isFilterable: def.isFilterable ?? false,
        isSearchable: def.isSearchable ?? false,
        isVariantAxis: def.isVariantAxis ?? false,
        isActive: true,
        displayOrder: def.displayOrder,
        options: {
          create: pairs.map(([value, label], index) => ({
            value,
            label,
            displayOrder: index,
          })),
        },
      },
      include: { options: { orderBy: { displayOrder: 'asc' } } },
    });
    attributeByKey.set(def.key, row.id);
    optionIdsByKey.set(def.key, row.options.map((o) => o.id));
  }
  console.log(`   ✅ ${METADATA_REGISTRY.length} attributs au registre`);

  // 3. Schéma attendu par chaque catégorie de boutique : on rattache le
  //    schéma de l'univers (slug) à TOUTES les catégories de boutique qui
  //    portent ce slug — c'est la catégorie de la boutique qui porte son
  //    propre schéma.
  let schemaLinks = 0;
  for (const [slug, schema] of Object.entries(METADATA_CATEGORY_SCHEMAS)) {
    const targets = categoriesBySlug.get(slug);
    if (!targets?.length) continue;
    for (const category of targets) {
      const data = schema
        .map((entry, index) => {
          const attributeDefinitionId = attributeByKey.get(entry.key);
          if (!attributeDefinitionId) return null;
          return {
            categoryId: category.id,
            attributeDefinitionId,
            isRequired: entry.isRequired ?? false,
            displayOrder: index,
          };
        })
        .filter((d): d is NonNullable<typeof d> => d !== null);
      if (!data.length) continue;
      await prisma.categoryAttribute.createMany({ data });
      schemaLinks += data.length;
    }
  }
  console.log(`   ✅ ${schemaLinks} rattachements catégorie ↔ attribut`);

  // 5. Valeurs d'attributs des produits + journal de création
  const seedProducts = await prisma.product.findMany({
    select: {
      id: true,
      name: true,
      price: true,
      stock: true,
      sku: true,
      category: { select: { slug: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  const metadataValues: Prisma.ProductAttributeCreateManyInput[] = [];
  const metadataLogs: Prisma.ProductChangeLogCreateManyInput[] = [];

  seedProducts.forEach((product, index) => {
    const slug = product.category?.slug ?? null;

    metadataLogs.push({
      productId: product.id,
      actorRole: 'SYSTEM',
      action: 'CREATE',
      field: 'name',
      oldValue: null,
      newValue: product.name,
      source: 'seed',
    });
    metadataLogs.push({
      productId: product.id,
      actorRole: 'SYSTEM',
      action: 'CREATE',
      field: 'price',
      oldValue: null,
      newValue: product.price.toString(),
      source: 'seed',
    });

    if (!slug) return;
    const schema = METADATA_CATEGORY_SCHEMAS[slug] ?? [];
    for (const entry of schema) {
      const definitionId = attributeByKey.get(entry.key);
      if (!definitionId) continue;
      const built = buildSeedAttributeValue(
        entry.key,
        slug,
        index,
        optionIdsByKey.get(entry.key) ?? [],
      );
      if (!built) continue;

      metadataValues.push({
        productId: product.id,
        attributeDefinitionId: definitionId,
        optionId: built.optionId ?? null,
        textValue: built.text ?? null,
        numberValue:
          built.number !== undefined ? new Prisma.Decimal(built.number) : null,
        booleanValue: null,
      });
      metadataLogs.push({
        productId: product.id,
        actorRole: 'SYSTEM',
        action: 'CREATE',
        field: `attr:${entry.key}`,
        oldValue: null,
        newValue: built.display,
        attributeDefinitionId: definitionId,
        source: 'seed',
      });
    }
  });

  for (let i = 0; i < metadataValues.length; i += 500) {
    await prisma.productAttribute.createMany({ data: metadataValues.slice(i, i + 500) });
  }
  for (let i = 0; i < metadataLogs.length; i += 500) {
    await prisma.productChangeLog.createMany({ data: metadataLogs.slice(i, i + 500) });
  }
  console.log(
    `   ✅ ${metadataValues.length} valeurs d'attributs et ${metadataLogs.length} entrées de journal`,
  );

  /* -- Dossiers KYC & certification --------------------------------------- */
  /*
   * Règle métier critique : une boutique n'apparaît dans le catalogue public
   * que si son propriétaire possède au moins un dossier KYC APPROVED
   * (cf. SellerEligibilityService.sellableBoutiqueWhere). Le seed respecte
   * cette règle pour alimenter réellement le marketplace, tout en laissant
   * quelques dossiers en attente pour que la console d'administration ait
   * de la matière à traiter.
   */
  const kycApprovedOwners = new Set<string>();
  const kycWaitStates: KycDossierStatus[] = [
    KycDossierStatus.UNDER_REVIEW,
    KycDossierStatus.REJECTED,
    KycDossierStatus.DRAFT,
  ];
  let kycWaitIdx = 0;
  let activeSeen = 0;

  const allBoutiqueRows = await prisma.boutique.findMany({
    select: {
      id: true,
      name: true,
      ownerId: true,
      status: true,
      city: true,
      country: true,
      phone: true,
      email: true,
    },
  });

  for (const b of allBoutiqueRows) {
    const isDemoVitrine = b.id === boutiqueIds[3]; // Wax & Co Cotonou
    let status: KycDossierStatus;

    if (isDemoVitrine) {
      status = KycDossierStatus.SUBMITTED;
    } else if (b.status !== BoutiqueStatus.ACTIVE) {
      status = KycDossierStatus.DRAFT;
    } else if (kycApprovedOwners.has(b.ownerId)) {
      // Le propriétaire est déjà vérifié : un dossier APPROVED couvre toutes
      // ses boutiques, on n'en crée pas un second.
      continue;
    } else if (activeSeen % 9 === 2 && kycWaitIdx < kycWaitStates.length) {
      status = kycWaitStates[kycWaitIdx];
      kycWaitIdx += 1;
    } else {
      status = KycDossierStatus.APPROVED;
      kycApprovedOwners.add(b.ownerId);
    }
    activeSeen += 1;

    await prisma.kycDossier.create({
      data: {
        boutiqueId: b.id,
        ownerId: b.ownerId,
        sellerType: pick([KycSellerType.INDIVIDUAL, KycSellerType.INDIVIDUAL, KycSellerType.COMPANY]),
        status,
        firstName: b.name.split(' ')[0] ?? 'Vendeur',
        lastName: b.name.split(' ').slice(1).join(' ') || 'ZennShop',
        country: b.country,
        city: b.city,
        phone: b.phone,
        email: b.email,
        legalName: b.name,
        businessAddress: `${b.city}, ${b.country}`,
        idDocumentType: 'CNI',
        privacyAcceptedAt: randDate(new Date('2026-06-01T00:00:00.000Z'), new Date('2026-10-01T00:00:00.000Z')),
        submittedAt:
          status === KycDossierStatus.DRAFT
            ? null
            : randDate(new Date('2026-07-01T00:00:00.000Z'), new Date('2026-11-01T00:00:00.000Z')),
        lastReviewedAt:
          status === KycDossierStatus.APPROVED || status === KycDossierStatus.REJECTED
            ? randDate(new Date('2026-09-01T00:00:00.000Z'), new Date('2026-11-20T00:00:00.000Z'))
            : null,
        decisionReason:
          status === KycDossierStatus.REJECTED
            ? 'Pièce d’identité illisible — nouvelle photo demandée au vendeur.'
            : null,
        submissionCount: status === KycDossierStatus.DRAFT ? 0 : 1,
      },
    });
  }
  console.log(`   ✅ dossiers KYC créés (${allBoutiqueRows.length} boutiques couvertes)`);

  /* -- Certification boutique (file de validation administrateur) ---------- */
  const certifications: Array<[string, ShopCertificationStatus, string | null]> = [
    [boutiqueIds[0], ShopCertificationStatus.APPROVED, null],
    [boutiqueIds[1], ShopCertificationStatus.SUBMITTED, null],
    [boutiqueIds[2], ShopCertificationStatus.UNDER_REVIEW, null],
    [boutiqueIds[6], ShopCertificationStatus.REJECTED, 'Dossier incomplet : attestation d’assurance manquante.'],
    [boutiqueIds[3], ShopCertificationStatus.NOT_REQUESTED, null],
  ];
  for (const [boutiqueId, status, reason] of certifications) {
    await prisma.shopCertificationDossier.create({
      data: {
        boutiqueId,
        status,
        businessSummary: 'Dossier de certification boutique déposé par le vendeur.',
        criteriaSnapshot: { checkedAt: new Date().toISOString(), criteriaVersion: 1 },
        submittedAt:
          status === ShopCertificationStatus.NOT_REQUESTED
            ? null
            : randDate(new Date('2026-09-01T00:00:00.000Z'), new Date('2026-11-10T00:00:00.000Z')),
        lastReviewedAt:
          status === ShopCertificationStatus.APPROVED || status === ShopCertificationStatus.REJECTED
            ? randDate(new Date('2026-10-01T00:00:00.000Z'), new Date('2026-11-20T00:00:00.000Z'))
            : null,
        decisionReason: reason,
        submissionCount: status === ShopCertificationStatus.NOT_REQUESTED ? 0 : 1,
      },
    });

    // Le statut de certification est aussi porté par la boutique : c'est lui
    // qui alimente le badge public « Boutique vérifiée ».
    if (status !== ShopCertificationStatus.NOT_REQUESTED) {
      await prisma.boutique.update({
        where: { id: boutiqueId },
        data: {
          certificationStatus: status,
          certificationRequiredAt: new Date('2026-09-01T00:00:00.000Z'),
          certificationGraceDeadlineAt: new Date('2026-12-01T00:00:00.000Z'),
          certificationMandatoryReason:
            status === ShopCertificationStatus.REJECTED
              ? 'Certification obligatoire pour les boutiques dépassant le seuil de vente.'
              : null,
        },
      });
    }
  }
  console.log(`   ✅ ${certifications.length} dossiers de certification boutique`);

  /* -- Commandes ------------------------------------------------------------ */
  const statusPool = shuffle(spread(ORDER_STATUS_POOL));
  const paymentPool = shuffle(spread(PAYMENT_METHOD_POOL));

  // 602 commandes portent une ligne, 23 sont vides (soit 625 lignes au total)
  const withItem = new Set<number>();
  for (let i = 0; i < TARGET.orderItems; i++) withItem.add(i);

  const orderBoutiqueIds = boutiquesWithProducts;
  let itemCounter = 0;

  for (let i = 0; i < TARGET.orders; i++) {
    const boutiqueId = pick(orderBoutiqueIds);
    const products = productByBoutique.get(boutiqueId) ?? allProducts;
    const product = products.length ? pick(products) : undefined;
    const status = statusPool[i];
    const paymentMethod = paymentPool[i];
    const place = CITIES[i % CITIES.length];
    const customer = clients[i % clients.length];
    const customerName = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 5) % LAST_NAMES.length]}`;
    const createdAt = randDate(ORDER_DATE_START, ORDER_DATE_END);

    const quantity = product ? randInt(1, 3) : 1;
    const unitPrice = product ? Number(product.price) : randInt(5, 60) * 1000;
    const deliveryPrice = paymentMethod === PaymentMethod.CASH_ON_DELIVERY ? 1500 : 0;
    const total = unitPrice * quantity + deliveryPrice;

    const order = await prisma.order.create({
      data: {
        reference: `ZS-SEED-${String(i + 1).padStart(5, '0')}`,
        boutiqueId,
        userId: customer?.id,
        customerName,
        customerPhone: `+225 ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))}`,
        customerEmail: client?.email ?? `client-${i}@zennshop.test`,
        address: `${randInt(1, 120)} rue ${randInt(1, 60)}`,
        city: place.city,
        country: place.country,
        status,
        paymentMethod,
        deliveryPrice,
        total,
        createdAt,
        ...(status === OrderStatus.DELIVERED || status === OrderStatus.SHIPPING
          ? { paidAt: new Date(createdAt.getTime() + 3600_000) }
          : {}),
        ...(status === OrderStatus.CANCELLED
          ? { cancellationReason: pick(REASONS_CANCEL) }
          : {}),
        ...(paymentMethod === PaymentMethod.WHATSAPP_DIRECT
          ? { deliveryContact: `+225 ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))}` }
          : {}),
      },
    });

    if (product && withItem.has(itemCounter)) {
      itemCounter += 1;
      await prisma.orderItem.create({
        data: {
          orderId: order.id,
          productId: product.id,
          productName: product.name,
          quantity,
          unitPrice,
        },
      });
    }
  }
  console.log(`   ✅ ${TARGET.orders} commandes et ${itemCounter} lignes de commande`);

  /* ---------------------------------------------------------------- 4.6
   * Conversations & messages
   * ---------------------------------------------------------------- */
  const conversations = [];
  for (let i = 0; i < TARGET.conversations; i++) {
    const boutiqueId = pick(boutiquesWithProducts);
    const place = CITIES[i % CITIES.length];
    const products = productByBoutique.get(boutiqueId) ?? allProducts;
    const product = products.length ? pick(products) : undefined;
    const customer = clients[i % clients.length];
    const conv = await prisma.conversation.create({
      data: {
        boutiqueId,
        userId: customer?.id,
        clientName: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]}`,
        clientPhone: `+221 ${String(randInt(70, 89))} ${String(randInt(10, 99))} ${String(randInt(10, 99))} ${String(randInt(10, 99))}`,
        productId: product?.id ?? null,
        productName: product?.name ?? null,
        productPrice: product ? String(product.price) : null,
        productImage: product ? '/assets/produits/mode2.jpg' : null,
        channelType: 'SELLER_CLIENT',
        createdAt: randDate(ORDER_DATE_START, ORDER_DATE_END),
        lastMessageAt: randDate(ORDER_DATE_START, ORDER_DATE_END),
      },
    });
    conversations.push({ id: conv.id, city: place.city });
  }

  let messageCount = 0;
  for (let i = 0; i < TARGET.messages; i++) {
    const conv = conversations[i % conversations.length];
    const fromSeller = i % 2 === 1;
    const pool = fromSeller ? SELLER_REPLIES : CONVERSATION_OPENERS;
    await prisma.message.create({
      data: {
        conversationId: conv.id,
        senderRole: fromSeller ? MessageSender.VENDEUR : MessageSender.CLIENT,
        senderId: fromSeller ? undefined : clients[i % clients.length]?.id,
        content: pool[i % pool.length].replace('{city}', conv.city),
        createdAt: randDate(ORDER_DATE_START, ORDER_DATE_END),
      },
    });
    messageCount += 1;
  }
  console.log(`   ✅ ${conversations.length} conversations et ${messageCount} messages`);

  /* ---------------------------------------------------------------- 4.7
   * Avis produits
   * ---------------------------------------------------------------- */
  const reviewable = allProducts.slice(0, 8);
  let reviewCount = 0;
  for (let i = 0; i < TARGET.reviews; i++) {
    const product = reviewable[i % reviewable.length];
    if (!product) continue;
    await prisma.review.create({
      data: {
        productId: product.id,
        author: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 9) % LAST_NAMES.length][0]}.`,
        rating: pick([5, 5, 4, 4, 4, 3, 5]),
        comment: REVIEW_TEXTS[i % REVIEW_TEXTS.length],
        createdAt: randDate(ORDER_DATE_START, ORDER_DATE_END),
      },
    });
    reviewCount += 1;
  }
  console.log(`   ✅ ${reviewCount} avis produits`);

  /* ---------------------------------------------------------------- 4.8
   * Abonnements, zones de livraison, demande de retrait, vérification
   * ---------------------------------------------------------------- */
  const planIds = [...planBySlug.values()];
  for (let i = 0; i < TARGET.subscriptions; i++) {
    const boutiqueId = boutiqueIds[i % boutiqueIds.length];
    const planId = planIds[i % planIds.length];
    const plan = plans.find((p) => planBySlug.get(p.slug) === planId);
    const isTrial = i === 1;
    await prisma.subscription.create({
      data: {
        boutiqueId,
        planId,
        status: i === 0 ? SubscriptionStatus.ACTIVE : isTrial ? SubscriptionStatus.TRIAL : SubscriptionStatus.ACTIVE,
        price: plan?.price ?? 0,
        startsAt: new Date('2026-08-01T00:00:00.000Z'),
        currentPeriodStart: new Date('2026-11-01T00:00:00.000Z'),
        currentPeriodEnd: new Date('2026-12-01T00:00:00.000Z'),
        // Date de fin d'essai : sans elle, la carte « Essais arrivant à
        // expiration » de /admin/subscriptions reste vide.
        trialEndsAt: isTrial ? new Date('2026-12-03T00:00:00.000Z') : null,
      },
    });
  }
  console.log(`   ✅ ${TARGET.subscriptions} abonnements`);

  const zones = [
    ['Abidjan', "District d'Abidjan", 'Cocody', 'Riviera'],
    ['Abidjan', "District d'Abidjan", 'Plateau', 'Zone 4'],
    ['Abidjan', "District d'Abidjan", 'Yopougon', 'Siporex'],
    ['Dakar', 'Dakar', 'Plateau', 'Fass'],
    ['Dakar', 'Dakar', 'Almadies', 'Ngor'],
    ['Dakar', 'Dakar', 'Pikine', 'Thiaroye'],
    ['Cotonou', 'Littoral', 'Cotonou 2', 'Akpakpa'],
    ['Cotonou', 'Littoral', 'Abomey-Calavi', 'Godomey'],
    ['Bamako', 'District du Mali', 'Bamako', 'Medine'],
    ['Ouagadougou', 'Centre', 'Ouaga', 'Tanghin'],
    ['Douala', 'Littoral', 'Douala 1', 'Akwa'],
    ['Lomé', 'Maritime', 'Lomé', 'Nyékonakpoè'],
  ];
  for (const [name, department, commune, quartier] of zones) {
    await prisma.deliveryZone.create({
      data: {
        name,
        department,
        commune,
        quartier,
        code: `${department.slice(0, 3).toUpperCase()}-${commune.slice(0, 3).toUpperCase()}-${String(randInt(100, 999))}`,
        isActive: true,
      },
    });
  }
  console.log(`   ✅ ${zones.length} zones de livraison`);

  await prisma.withdrawalRequest.create({
    data: {
      boutiqueId: boutiqueIds[0],
      amount: 125000,
      status: WithdrawalStatus.PENDING,
      paymentInfo: 'Orange Money — +225 07 08 09 10 11',
      createdAt: new Date('2026-11-20T10:00:00.000Z'),
    },
  });
  console.log('   ✅ 1 demande de retrait en attente');

  await prisma.verificationDocument.create({
    data: {
      boutiqueId: boutiqueIds[3],
      ownerId: business.id,
      type: VerificationDocumentType.REGISTRE,
      label: 'Registre de commerce',
      url: '/assets/documents/registre-commerce.pdf',
      status: 'pending',
      createdAt: new Date('2026-11-15T09:00:00.000Z'),
    },
  });
  console.log('   ✅ 1 document de vérification en attente');

  /* ---------------------------------------------------------------- 4.9
   * Signalements, journal admin, notes admin, paramètres plateforme
   * ---------------------------------------------------------------- */
  const reports = [
    {
      targetType: ModerationTargetType.PRODUCT,
      targetId: allProducts[0]?.id ?? '',
      targetLabel: allProducts[0]?.name ?? 'Produit',
      reason: 'Prix non conforme au marché',
      severity: 'low',
    },
    {
      targetType: ModerationTargetType.BOUTIQUE,
      targetId: boutiqueIds[4] ?? '',
      targetLabel: BOUTIQUES[4]?.name ?? 'Boutique',
      reason: 'Images de produits non professionnelles',
      severity: 'medium',
    },
    {
      targetType: ModerationTargetType.REVIEW,
      targetId: allProducts[1]?.id ?? '',
      targetLabel: 'Avis signalé',
      reason: 'Contenu injurieux',
      severity: 'high',
    },
  ];
  for (const r of reports) {
    await prisma.moderationReport.create({
      data: {
        targetType: r.targetType,
        targetId: r.targetId,
        targetLabel: r.targetLabel,
        reason: r.reason,
        details: 'Signalement transmis automatiquement par la modération automatique.',
        severity: r.severity,
        status: ModerationStatus.NEW,
        reporterId: client.id,
        createdAt: randDate(ORDER_DATE_START, ORDER_DATE_END),
      },
    });
  }
  console.log(`   ✅ ${reports.length} signalements de modération`);

  /*
   * Le journal d'audit est produit par `rebuildAuditTimeline` en fin de seed
   * (voir prisma/audit-seed.ts) : il génère des décisions échelonnées sur les
   * 30 derniers jours, avec de vraies cibles (boutiques, produits, commandes)
   * et de vrais acteurs. Une place isolée ici aurait un horodatage arbitraire.
   */
  console.log('   ✅ Journal d’audit : voir la chronologie en fin de seed');

  await prisma.adminNote.create({
    data: {
      targetType: 'Boutique',
      targetId: boutiqueIds[3] ?? '',
      content:
        'Dossier de certification incomplet : demander une pièce d’identité au vendeur avant validation.',
      adminId: admin.id,
    },
  });
  console.log('   ✅ 1 note administrateur');
  const auditTimeline = await rebuildAuditTimeline(prisma);
  console.log(
    `   ✅ Chronologie d audit : ${auditTimeline.statements} passes (catalogue, journal, décisions)`,
  );

  const trafficSeed = await generateTraffic(prisma, { random: rnd });
  console.log(
    `   ✅ Trafic mesuré : ${trafficSeed.events} visites, ${trafficSeed.sessions} sessions, ${trafficSeed.converted} commandes rattachées`,
  );

  /* ---------------------------------------------------------------- 4.9
   * Paramètres de la plateforme (doc 11)
   *
   * IMPORTANT : la forme est STRICTEMENT imbriquée par section, car c'est
   * le contrat `AdminPlatformSettings` consommé par /admin/settings.
   * Un objet plat ferait planter `useDraft(settings.general)`
   * (draft.platformName sur un `undefined`).
   * ---------------------------------------------------------------- */
  const categoryRows = await prisma.category.findMany({
    include: { _count: { select: { products: true } } },
  });
  /** Description courte affichée dans /admin/settings → Catalogue & catégories */
  const CATEGORY_DESCRIPTIONS: Record<string, string> = {
    'Téléphone': "Smartphones et communicateurs mobiles.",
    'Audio': "Enceintes, casques et audio nomade.",
    'Accessoires': "Sacs, accessoires du quotidien et petits compléments.",
    'Mode & Vêtements': "Prêt-à-porter, wax et vêtements africains.",
    'Beauté & Soins': "Cosmétiques naturels et soins du corps.",
    'Tissus Wax': "Pagnes wax, bazin et tissus traditionnels.",
    'High-Tech': "Gadgets, accessoires et équipements connectés.",
    'Artisanat': "Artisanat local et créations faites main.",
  };
  const catalogCategories = new Map<
    string,
    { id: string; name: string; description: string | null; active: boolean; productsCount: number }
  >();
  for (const c of categoryRows) {
    const existing = catalogCategories.get(c.name);
    if (existing) {
      existing.productsCount += c._count.products;
    } else {
      catalogCategories.set(c.name, {
        id: c.id,
        name: c.name,
        description: CATEGORY_DESCRIPTIONS[c.name] ?? null,
        active: true,
        productsCount: c._count.products,
      });
    }
  }

  const adminLastActiveAt = new Date('2026-11-28T18:00:00.000Z').toISOString();

  const platformSettingsData = {
    general: {
      platformName: 'ZennShop',
      description: "La marketplace de référence des commerçants d'Afrique de l'Ouest.",
      supportEmail: 'support@zennshop.test',
      contactPhone: '+225 01 00 00 00 01',
    },
    stores: {
      allowVendorCreation: true,
      maxStoresPerVendor: 3,
      newStoreStatus: 'PENDING',
      publicVisibility: 'active_verified',
      autoSuspendOnViolation: true,
    },
    verification: {
      verificationRequired: true,
      allowPublishBeforeVerified: false,
      documents: [
        { id: 'id_card', label: "Pièce d'identité", required: true },
        { id: 'business_registration', label: 'Registre du commerce', required: true },
        { id: 'proof_of_address', label: "Justificatif d'adresse", required: false },
        { id: 'bank_details', label: 'Coordonnées bancaires', required: true },
      ],
    },
    orders: {
      guestCheckoutEnabled: true,
      autoCancelAfterDays: 7,
      cancellationReasonRequired: true,
      requireAdminConfirmStatus: false,
    },
    subscriptions: {
      freeTrialEnabled: true,
      trialDays: 14,
      warnOnPlanChange: true,
      allowYearlyBilling: false,
    },
    catalog: {
      hideSuspendedStoreProducts: true,
      categories: [...catalogCategories.values()],
    },
    roles: {
      defaultNewUserRole: 'CLIENT',
      roles: [
        {
          id: 'super_admin',
          name: 'Super administrateur',
          description: "Accès complet à toutes les sections de l'administration.",
          permissions: ['*'],
        },
        {
          id: 'moderator',
          name: 'Modérateur',
          description: 'Supervise les signalements, les boutiques et les avis.',
          permissions: ['moderation.read', 'moderation.write', 'stores.read', 'reviews.read'],
        },
        {
          id: 'support',
          name: 'Support',
          description: 'Répond aux clients et consulte les commandes.',
          permissions: ['orders.read', 'users.read', 'conversations.read'],
        },
      ],
    },
    notifications: {
      system: [
        {
          id: 'order_confirmation',
          label: 'Confirmation de commande',
          description: 'Confirmation envoyée au client après paiement.',
          enabled: true,
        },
        {
          id: 'new_boutique',
          label: 'Nouvelle boutique',
          description: "Alerte lors de la création d'une boutique.",
          enabled: true,
        },
        {
          id: 'review_published',
          label: 'Avis publié',
          description: "Notification lors de la publication d'un avis.",
          enabled: false,
        },
        {
          id: 'stock_alert',
          label: 'Rupture de stock',
          description: 'Alerte envoyée au vendeur sur un stock épuisé.',
          enabled: true,
        },
      ],
      adminAlerts: [
        {
          id: 'critical_events',
          label: 'Événements critiques',
          description: 'Signalements, incidents et anomalies.',
          enabled: true,
        },
        {
          id: 'verification',
          label: 'Vérifications',
          description: 'Nouveaux dossiers de vérification en attente.',
          enabled: true,
        },
        {
          id: 'suspicious_payout',
          label: 'Retraits suspects',
          description: 'Demande de retrait dépassant le seuil de confiance.',
          enabled: true,
        },
        {
          id: 'weekly_digest',
          label: 'Résumé hebdomadaire',
          description: 'Synthèse de la plateforme chaque lundi.',
          enabled: false,
        },
      ],
    },
    security: {
      passwordMinLength: 8,
      maxLoginAttempts: 5,
      sessionTimeoutHours: 72,
      requireConfirmationSensitive: true,
      twoFactorForAdmins: false,
    },
    admins: [
      {
        id: admin.id,
        name: admin.name ?? 'Admin ZennShop',
        email: admin.email,
        role: 'Super administrateur',
        lastActiveAt: adminLastActiveAt,
        active: true,
      },
      {
        id: secondAdmin.id,
        name: secondAdmin.name ?? 'Superviseur ZennShop',
        email: secondAdmin.email,
        role: 'Modérateur',
        lastActiveAt: adminLastActiveAt,
        active: true,
      },
    ],
  };

  await prisma.platformSettings.upsert({
    where: { id: 'global' },
    update: {
      data: platformSettingsData as unknown as Prisma.InputJsonValue,
      updatedById: admin.id,
    },
    create: {
      id: 'global',
      data: platformSettingsData as unknown as Prisma.InputJsonValue,
      updatedById: admin.id,
    },
  });
  console.log('   ✅ paramètres de la plateforme (10 sections imbriquées)');

  /* ---------------------------------------------------------------- 4.10
   * Résumé
   * ---------------------------------------------------------------- */
  const [users, boutiques, products, orders, items, convos, msgs, reviews] =
    await Promise.all([
      prisma.user.count(),
      prisma.boutique.count(),
      prisma.product.count(),
      prisma.order.count(),
      prisma.orderItem.count(),
      prisma.conversation.count(),
      prisma.message.count(),
      prisma.review.count(),
    ]);

  const [attributes, attributeValueCount, changeLogCount, schemaLinkCount] =
    await Promise.all([
      prisma.attributeDefinition.count(),
      prisma.productAttribute.count(),
      prisma.productChangeLog.count(),
      prisma.categoryAttribute.count(),
    ]);

  console.log('\n══════════════════════════════════════════');
  console.log('  SEED TERMINÉ');
  console.log('══════════════════════════════════════════');
  console.log(`  Utilisateurs  : ${users}`);
  console.log(`  Boutiques     : ${boutiques}`);
  console.log(`  Produits      : ${products}`);
  console.log(`  Commandes     : ${orders}`);
  console.log(`  Lignes commande: ${items}`);
  console.log(`  Conversations : ${convos}`);
  console.log(`  Messages      : ${msgs}`);
  console.log(`  Avis          : ${reviews}`);
  console.log(`  Schémas par catégorie : ${schemaLinkCount}`);
  console.log(`  Attributs     : ${attributes}`);
  console.log(`  Valeurs d'attributs : ${attributeValueCount}`);
  console.log(`  Journal des modifications : ${changeLogCount}`);
  console.log('');
  console.log('  COMPTE ADMIN : admin@zennshop.test / Admin2004');
  console.log('  COMPTE VENDEUR : starter@zennshop.test / starter1234');
  console.log('  COMPTE VENDEUR : business@zennshop.test / business1234');
  console.log('  COMPTE CLIENT : client@zennshop.test / client1234');
  console.log('══════════════════════════════════════════\n');
}

main()
  .catch((e) => {
    console.error('❌ Erreur du seed :', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

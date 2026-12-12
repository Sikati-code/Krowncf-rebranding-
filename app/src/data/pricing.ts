// Single source of truth for everything the site sells. Imported by the pages
// AND matched by the payment verification endpoints in /admin/web_api, so the
// server always grants these exact amounts.
//
// Generous customer-first coin packs + Krown Design Studio Monthly Plans.
// Free designs export for 0 coins; paid designs cost 1 coin; coins never expire.

export type Gateway = 'paystack' | 'monetbil' | 'bachs';

export const WELCOME_BONUS_COINS = 5;
export const FREE_STUDIO_PHOTO_UPLOADS = 3;
export const FREE_STUDIO_FONT_UPLOADS = 3;

export interface CreditPack {
  id: 'single' | 'pack5' | 'pack10';
  credits: number;
  /** Price in Naira. */
  ngn: number;
  /** Price in Central African Francs. */
  xaf: number | null;
  name: { en: string; fr: string };
  blurb: { en: string; fr: string };
  badge?: { en: string; fr: string };
  highlight?: boolean;
}

export interface StudioMonthlyPlan {
  id: 'free' | 'studio_creator' | 'studio_pro';
  creditsPerMonth: number;
  ngn: number;
  xaf: number;
  name: { en: string; fr: string };
  tagline: { en: string; fr: string };
  badge?: { en: string; fr: string };
  highlight?: boolean;
  perks: { en: string[]; fr: string[] };
}

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: 'single',
    credits: 3,
    ngn: 1000,
    xaf: 450,
    name: { en: 'Starter Pack · 3 Coins', fr: 'Pack Découverte · 3 Pièces' },
    blurb: {
      en: 'Download or export any 3 paid designs clean (₦333 / 150 FCFA each).',
      fr: 'Exportez ou téléchargez 3 designs payants sans filigrane (150 FCFA / design).',
    },
    badge: { en: '3× Value', fr: '3× Plus' },
  },
  {
    id: 'pack5',
    credits: 15,
    ngn: 3500,
    xaf: 1500,
    name: { en: 'Creator Pack · 15 Coins', fr: 'Pack Créateur · 15 Pièces' },
    blurb: {
      en: '15 clean HD exports & source packs — save 30% per coin!',
      fr: '15 exports HD et packs sources sans filigrane — économisez 30 % !',
    },
    badge: { en: 'Save 30%', fr: 'Économisez 30 %' },
  },
  {
    id: 'pack10',
    credits: 35,
    ngn: 6500,
    xaf: 2800,
    name: { en: 'Super Pack · 35 Coins (30 + 5 Free)', fr: 'Super Pack · 35 Pièces (30 + 5 Offertes)' },
    blurb: {
      en: 'Our best coin deal: 30 coins + 5 FREE bonus coins (35 total)! Never expires.',
      fr: 'Notre meilleure offre : 30 pièces + 5 pièces OFFERTES (35 au total) ! Sans expiration.',
    },
    badge: { en: 'Best Value · +5 Free', fr: 'Meilleur Prix · +5 Offertes' },
    highlight: true,
  },
];

export const STUDIO_PLANS: StudioMonthlyPlan[] = [
  {
    id: 'free',
    creditsPerMonth: 0,
    ngn: 0,
    xaf: 0,
    name: { en: 'Free Studio Starter', fr: 'Studio Gratuit' },
    tagline: {
      en: 'Start designing right away with 5 free welcome coins.',
      fr: 'Commencez à créer dès maintenant avec 5 pièces de bienvenue.',
    },
    perks: {
      en: [
        '5 FREE Welcome Coins on account creation',
        'Earn +1 Coin for every 1 person you share with',
        'Free watermark-free export on all Free designs & blank canvases',
        '35+ Free Google Fonts built into Krown Design Studio',
        'Up to 3 Free Photo uploads & 3 Free Custom Font uploads',
        'Free watermarked preview downloads on paid designs',
      ],
      fr: [
        '5 pièces de bienvenue OFFERTES à la création du compte',
        'Gagnez +1 pièce pour chaque personne avec qui vous partagez',
        'Export gratuit sans filigrane sur tous les designs gratuits & canevas vierges',
        'Plus de 35 polices Google gratuites intégrées dans le Studio',
        'Jusqu’à 3 imports photo gratuits & 3 polices personnalisées gratuites',
        'Téléchargement gratuit avec filigrane sur les designs payants',
      ],
    },
  },
  {
    id: 'studio_creator',
    creditsPerMonth: 25,
    ngn: 3500,
    xaf: 1500,
    name: { en: 'Studio Creator Monthly', fr: 'Studio Créateur Mensuel' },
    tagline: {
      en: 'Built for artists, churches, promoters & daily social creators.',
      fr: 'Idéal pour artistes, églises, promoteurs et créateurs quotidiens.',
    },
    badge: { en: 'Most Popular', fr: 'Le Plus Populaire' },
    highlight: true,
    perks: {
      en: [
        '25 Coins credited every month (never expire & roll over!)',
        'Unlimited Photo uploads in Krown Design Studio (no 3-file cap)',
        'Unlimited Custom Font uploads (.ttf, .otf, .woff)',
        'Unlimited AI Background Removal, Magic Crop & 2× HD Upscale',
        'Watermark-free HD PNG, JPG, Print-Ready PDF & 5s Motion Reel exports',
        'Access to all 35+ Free Google Fonts & 1-click Social Resize',
      ],
      fr: [
        '25 pièces créditées chaque mois (cumulables et sans expiration !)',
        'Imports Photo ILLIMITÉS dans Krown Design Studio',
        'Imports de Polices personnalisées ILLIMITÉS (.ttf, .otf, .woff)',
        'Suppression d’arrière-plan IA, Magic Crop & HD Upscale 2× illimités',
        'Exports HD sans filigrane : PNG, JPG, PDF imprimable & Vidéo Reel 5s',
        'Accès aux 35+ polices Google gratuites & redimensionnement réseaux sociaux',
      ],
    },
  },
  {
    id: 'studio_pro',
    creditsPerMonth: 75,
    ngn: 8500,
    xaf: 3500,
    name: { en: 'Studio Pro / Agency Monthly', fr: 'Studio Pro / Agence Mensuel' },
    tagline: {
      en: 'Maximum coins & full commercial power for designers and agencies.',
      fr: 'Un maximum de pièces et tous les droits commerciaux pour agences.',
    },
    badge: { en: 'Best Agency Deal', fr: 'Offre Agence' },
    perks: {
      en: [
        '75 Coins credited every month (lowest cost per design!)',
        'Unlimited Photo uploads & Unlimited Custom Font uploads',
        'Download full editable source packs (.PSD / .AI / .CDR + bundled fonts)',
        'Full Commercial & Client License — sell finished flyers to unlimited clients',
        'Unlimited AI Background Removal, Paint-to-Erase Brush & 2× HD Upscale',
        'Priority WhatsApp & Email creative support + early template drops',
      ],
      fr: [
        '75 pièces créditées chaque mois (le tarif le plus bas par design !)',
        'Imports Photo & Polices personnalisées ILLIMITÉS',
        'Téléchargement des packs sources complets (.PSD / .AI / .CDR + polices)',
        'Licence Commerciale & Clients illimitée — vendez vos flyers librement',
        'Outils IA complets : détourage IA, gomme pinceau & HD Upscale 2×',
        'Support prioritaire WhatsApp & Email + accès anticipé aux nouveaux modèles',
      ],
    },
  },
];

/** Optional training materials, assets & templates (enrollment itself is free). */
export const MATERIALS = { ngn: 50000, xaf: 20000 as number | null };

export const formatNaira = (amount: number) => `₦${amount.toLocaleString('en-NG')}`;
export const formatXaf = (amount: number) => `${amount.toLocaleString('fr-FR').replace(/\s/g, ' ')} FCFA`;

/** What the checkout can sell. */
export type ProductId = CreditPack['id'] | 'studio_creator' | 'studio_pro' | `materials:${string}`;

export interface ResolvedProduct {
  id: ProductId;
  kind: 'pack' | 'plan' | 'materials';
  credits: number;
  ngn: number;
  xaf: number | null;
  courseId?: string;
}

export function resolveProduct(id: string): ResolvedProduct | null {
  const pack = CREDIT_PACKS.find((p) => p.id === id);
  if (pack) return { id: pack.id, kind: 'pack', credits: pack.credits, ngn: pack.ngn, xaf: pack.xaf };
  const plan = STUDIO_PLANS.find((p) => p.id === id && p.id !== 'free');
  if (plan) {
    return {
      id: plan.id as 'studio_creator' | 'studio_pro',
      kind: 'plan',
      credits: plan.creditsPerMonth,
      ngn: plan.ngn,
      xaf: plan.xaf,
    };
  }
  const m = /^materials:([a-z0-9-]{1,40})$/.exec(id);
  if (m) return { id: id as ProductId, kind: 'materials', credits: 0, ngn: MATERIALS.ngn, xaf: MATERIALS.xaf, courseId: m[1] };
  return null;
}

/** Gateways that can sell this product. */
export function gatewaysFor(_product: ResolvedProduct): Gateway[] {
  return ['bachs'];
}

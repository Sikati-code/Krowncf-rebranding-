import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'framer-motion';
import {
  Sparkles,
  Search,
  Plus,
  Upload,
  Wand2,
  Check,
  Coins,
  Crown,
  Palette,
  Square,
  Smartphone,
  FileImage,
  Monitor,
  Layers,
  Gift,
  ArrowRight,
  Loader2,
  Type,
} from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { useLanguage } from '../contexts/LanguageContext';
import { useUser } from '../contexts/UserContext';
import { useCheckout } from '../contexts/CheckoutContext';
import {
  fetchLatestItems,
  fetchPopularItems,
  fetchSearchResults,
  type LiveMediaItem,
} from '../lib/liveApi';
import {
  STUDIO_PLANS,
  FREE_STUDIO_PHOTO_UPLOADS,
  FREE_STUDIO_FONT_UPLOADS,
  WELCOME_BONUS_COINS,
  formatNaira,
  formatXaf,
} from '../data/pricing';

const QUICK_SIZES = [
  {
    id: 'square',
    label: 'Instagram / Square Post',
    labelFr: 'Post Carré / Instagram',
    dims: '1080 × 1080',
    w: 1080,
    h: 1080,
    icon: Square,
    gradient: 'from-krown-red/30 to-krown-orange/20',
  },
  {
    id: 'story',
    label: 'Story / WhatsApp Status',
    labelFr: 'Story / Statut WhatsApp',
    dims: '1080 × 1920',
    w: 1080,
    h: 1920,
    icon: Smartphone,
    gradient: 'from-purple-500/30 to-pink-500/20',
  },
  {
    id: 'flyer',
    label: 'Event Flyer / Poster',
    labelFr: 'Flyer Événement / Affiche',
    dims: '1200 × 1500',
    w: 1200,
    h: 1500,
    icon: FileImage,
    gradient: 'from-amber-500/30 to-orange-500/20',
  },
  {
    id: 'youtube',
    label: 'YouTube / Banner',
    labelFr: 'Miniature YouTube / Bannière',
    dims: '1280 × 720',
    w: 1280,
    h: 720,
    icon: Monitor,
    gradient: 'from-emerald-500/30 to-teal-500/20',
  },
];

const QUICK_PROMPTS = [
  'Church Flyer',
  'Birthday',
  'Music Cover',
  'Party Flyer',
  'Business',
  'Wedding',
  'Concert',
  'Food Menu',
];

export default function StudioLanding() {
  const { language } = useLanguage();
  const { user, hasPaidStudioPlan } = useUser();
  const { openCheckout } = useCheckout();
  const navigate = useNavigate();
  const isFr = language === 'fr';

  const [query, setQuery] = useState('');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [items, setItems] = useState<LiveMediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([fetchPopularItems(), fetchLatestItems()])
      .then(([popular, latest]) => {
        if (!active) return;
        const map = new Map<string, LiveMediaItem>();
        [...popular, ...latest].forEach((it) => {
          if (it?.id && !map.has(String(it.id))) map.set(String(it.id), it);
        });
        setItems(Array.from(map.values()));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const runSearch = async (term: string) => {
    const clean = term.trim();
    setQuery(term);
    if (!clean) {
      setSearching(true);
      try {
        const [popular, latest] = await Promise.all([fetchPopularItems(), fetchLatestItems()]);
        const map = new Map<string, LiveMediaItem>();
        [...popular, ...latest].forEach((it) => {
          if (it?.id && !map.has(String(it.id))) map.set(String(it.id), it);
        });
        setItems(Array.from(map.values()));
      } finally {
        setSearching(false);
      }
      return;
    }
    setSearching(true);
    try {
      const results = await fetchSearchResults(clean);
      setItems(results);
    } finally {
      setSearching(false);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const isFree = Boolean(item.is_free) || item.credit_cost === 0;
      if (priceFilter === 'free') return isFree;
      if (priceFilter === 'paid') return !isFree;
      return true;
    });
  }, [items, priceFilter]);

  const freeCount = useMemo(
    () => items.filter((item) => Boolean(item.is_free) || item.credit_cost === 0).length,
    [items],
  );

  return (
    <div
      className="min-h-screen bg-custom text-white overflow-x-hidden"
      style={{ backgroundImage: 'url(/assets/background.png)' }}
    >
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-krown-black/85 via-krown-black/95 to-krown-black" />
      <Header />

      <main className="relative z-10 pt-24 sm:pt-28 pb-20 px-4 sm:px-6 lg:px-12 xl:px-16">
        <div className="max-w-7xl mx-auto">
          {/* STUDIO HERO GREETING */}
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#230608] via-[#131318] to-[#0c0c10] p-6 sm:p-10 lg:p-12 shadow-2xl mb-10"
          >
            <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-krown-red/20 blur-[120px]" />
            <div className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-krown-orange/15 blur-[110px]" />

            <div className="relative z-10 max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-krown-red/15 border border-krown-red/35 text-xs font-bold uppercase tracking-wider text-krown-orange mb-4">
                <Palette className="w-3.5 h-3.5" />
                {isFr ? 'Krown Design Studio · Éditeur Instantané' : 'Krown Design Studio · Instant Browser Editor'}
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]">
                {isFr ? 'Quel design pouvons-nous vous aider à créer aujourd’hui ?' : 'Any Design we can help you with today?'}
              </h1>

              <p className="mt-4 text-sm sm:text-base text-white/70 max-w-2xl mx-auto">
                {isFr
                  ? 'Choisissez un modèle gratuit ou pro pour éditer immédiatement — texte, 35+ polices Google gratuites, suppression d’arrière-plan IA, ou démarrez d’un canevas vierge.'
                  : 'Pick any Free or Pro template to design directly in your browser — customize text, 35+ Free Google Fonts, AI background removal, or start from a blank canvas.'}
              </p>

              {/* Search bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(query);
                }}
                className="mt-7 max-w-2xl mx-auto"
              >
                <div className="relative flex items-center">
                  <Search className="w-5 h-5 text-white/40 absolute left-4 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isFr
                        ? 'Rechercher un flyer, affiche église, anniversaire, pochette musique...'
                        : 'Search templates: church flyer, birthday, music cover, party, business...'
                    }
                    className="w-full h-13 sm:h-14 pl-12 pr-32 rounded-2xl bg-black/60 border border-white/15 text-sm sm:text-base text-white placeholder:text-white/40 focus:outline-none focus:border-krown-orange/60 transition-colors"
                  />
                  <button
                    type="submit"
                    className="absolute right-2 h-10 px-5 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange text-white text-sm font-bold hover:brightness-110 transition-all flex items-center gap-1.5"
                  >
                    {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    {isFr ? 'Chercher' : 'Search'}
                  </button>
                </div>
              </form>

              {/* Quick prompt chips */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {QUICK_PROMPTS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void runSearch(chip)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium bg-white/5 hover:bg-white/15 border border-white/10 text-white/75 hover:text-white transition-colors"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {/* Primary Direct Actions */}
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/editor/blank?w=1080&h=1080&title=New%20Studio%20Design')}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange text-white font-bold shadow-glow hover:scale-[1.02] transition-transform flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  {isFr ? 'Créer un Design Vierge (Gratuit)' : 'Create Blank Design (Free Export)'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/editor/blank?upload=1')}
                  className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold flex items-center gap-2 transition-colors"
                >
                  <Upload className="w-4 h-4 text-krown-orange" />
                  {isFr ? 'Ouvrir mon PSD / ZIP / RAR' : 'Upload Your PSD / ZIP / RAR'}
                </button>
                <Link
                  to="/earn"
                  className="px-4 py-3 rounded-xl bg-yellow-400/10 hover:bg-yellow-400/20 border border-yellow-400/35 text-yellow-300 text-sm font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Gift className="w-4 h-4" />
                  {isFr ? `${WELCOME_BONUS_COINS} Pièces Offertes + 1/Partage` : `${WELCOME_BONUS_COINS} Free Signup Coins + 1/Share`}
                </Link>
              </div>
            </div>
          </motion.section>

          {/* QUICK START CANVAS PRESETS */}
          <section className="mb-12">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
                <Wand2 className="w-5 h-5 text-krown-orange" />
                {isFr ? 'Démarrer un format prêt à l’emploi' : 'Start From a Ready Size (100% Free Export)'}
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-white/55">
                <Type className="w-3.5 h-3.5 text-krown-orange" />
                {isFr
                  ? `35+ Polices Google Gratuites • ${FREE_STUDIO_PHOTO_UPLOADS} Photos & ${FREE_STUDIO_FONT_UPLOADS} Polices gratuites`
                  : `35+ Free Google Fonts • ${FREE_STUDIO_PHOTO_UPLOADS} Free Photo & ${FREE_STUDIO_FONT_UPLOADS} Free Font Uploads`}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {QUICK_SIZES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    navigate(
                      `/editor/blank?w=${preset.w}&h=${preset.h}&title=${encodeURIComponent(preset.label)}`,
                    )
                  }
                  className={`group text-left rounded-2xl border border-white/10 bg-gradient-to-br ${preset.gradient} hover:border-krown-orange/60 p-4 sm:p-5 transition-all hover:-translate-y-0.5`}
                >
                  <div className="w-10 h-10 rounded-xl bg-black/40 border border-white/15 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                    <preset.icon className="w-5 h-5 text-white" />
                  </div>
                  <p className="font-bold text-sm sm:text-base text-white">
                    {isFr ? preset.labelFr : preset.label}
                  </p>
                  <p className="text-xs text-white/60 mt-0.5">{preset.dims} px · Free Export</p>
                </button>
              ))}
            </div>
          </section>

          {/* DIRECT TEMPLATE GALLERY (CLICK TO DESIGN DIRECTLY!) */}
          <section className="mb-16">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
                  <Layers className="w-6 h-6 text-krown-red" />
                  {isFr ? 'Modèles prêts à éditer directement' : 'Click Any Template to Design Directly'}
                </h2>
                <p className="text-sm text-white/60 mt-1">
                  {isFr
                    ? 'Le Studio s’affiche instantanément pendant que les calques PSD se chargent en arrière-plan. Les designs gratuits s’exportent à 0 pièce !'
                    : 'Studio UI opens instantly while editable PSD layers load in the background. Free designs export clean for 0 coins!'}
                </p>
              </div>

              {/* Free vs Paid Filter Tabs */}
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10 self-start">
                {(
                  [
                    { id: 'all', label: isFr ? `Tous (${items.length})` : `All (${items.length})` },
                    { id: 'free', label: isFr ? `Gratuits (${freeCount})` : `Free (${freeCount})` },
                    { id: 'paid', label: isFr ? 'Pro · 1 Pièce' : 'Pro · 1 Coin' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPriceFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      priceFilter === tab.id
                        ? tab.id === 'free'
                          ? 'bg-emerald-500 text-black'
                          : 'bg-krown-red text-white'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="aspect-[4/5] rounded-2xl bg-white/5 border border-white/10 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-10 text-center">
                <p className="text-white/75 font-semibold mb-2">
                  {priceFilter === 'free'
                    ? isFr
                      ? 'Aucun design gratuit trouvé dans ce filtre pour le moment.'
                      : 'No free templates matched this filter yet — try "All" or start a Free Blank Canvas!'
                    : isFr
                      ? 'Aucun modèle trouvé pour cette recherche.'
                      : 'No templates matched that search.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setPriceFilter('all');
                      void runSearch('');
                    }}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold"
                  >
                    {isFr ? 'Afficher tous les modèles' : 'Show All Templates'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/editor/blank?w=1080&h=1080')}
                    className="px-4 py-2 rounded-xl bg-krown-red text-white text-sm font-bold"
                  >
                    {isFr ? 'Créer un Canevas Vierge Gratuit' : 'Create Free Blank Canvas'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {filteredItems.slice(0, 16).map((item) => {
                  const isFree = Boolean(item.is_free) || item.credit_cost === 0;
                  const img = item.preview_image;
                  return (
                    <div
                      key={item.id}
                      className="group relative rounded-2xl overflow-hidden border border-white/10 bg-[#141418] hover:border-krown-orange/60 transition-all flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/editor/${encodeURIComponent(String(item.id))}`)}
                        className="relative aspect-square w-full bg-black/50 overflow-hidden text-left"
                      >
                        {img ? (
                          <img
                            src={img}
                            alt={item.name}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/30 text-xs">
                            No preview
                          </div>
                        )}

                        {/* FREE vs 1 COIN BADGE */}
                        <span
                          className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold shadow-lg backdrop-blur-md ${
                            isFree
                              ? 'bg-emerald-500 text-black'
                              : 'bg-black/75 border border-yellow-400/50 text-yellow-300'
                          }`}
                        >
                          {isFree ? (isFr ? 'GRATUIT' : 'FREE') : `${item.credit_cost || 1} Coin`}
                        </span>

                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center p-3">
                          <span className="w-full py-2.5 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange text-white text-xs font-bold text-center shadow-glow flex items-center justify-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            {isFr ? 'Éditer dans le Studio' : 'Edit Directly in Studio'}
                          </span>
                        </div>
                      </button>

                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <p className="text-xs sm:text-sm font-bold text-white line-clamp-1">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-white/50 mt-0.5 line-clamp-1">
                            {(item.tags ? item.tags.split(',')[0]?.trim() : '') || (isFr ? 'Modèle Studio' : 'Studio Template')} ·{' '}
                            {isFree
                              ? isFr
                                ? 'Export Gratuit'
                                : 'Free Export'
                              : isFr
                                ? 'Export 1 Pièce'
                                : '1 Coin Export'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(`/editor/${encodeURIComponent(String(item.id))}`)}
                          className="w-full py-2 rounded-lg bg-white/5 hover:bg-krown-red text-white/85 hover:text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1"
                        >
                          {isFr ? 'Personnaliser' : 'Design Now'}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-6 text-center">
              <Link
                to="/designs/all"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-sm font-semibold text-white transition-colors"
              >
                {isFr ? 'Explorer les 15 000+ designs du catalogue' : 'Browse All 15,000+ Catalog Designs'}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </section>

          {/* STUDIO MONTHLY PLANS — WHAT PEOPLE GAIN IN EACH PLAN */}
          <section id="studio-plans" className="rounded-3xl border border-white/10 bg-black/50 p-6 sm:p-10">
            <div className="text-center max-w-2xl mx-auto mb-8">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-krown-orange/15 border border-krown-orange/40 text-krown-orange text-xs font-bold uppercase tracking-wider mb-3">
                <Crown className="w-3.5 h-3.5" />
                {isFr ? 'Plans Mensuels Krown Design Studio' : 'Krown Design Studio Monthly Plans'}
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold">
                {isFr ? 'Ce que vous gagnez avec chaque abonnement mensuel' : 'What You Gain in Each Monthly Plan'}
              </h2>
              <p className="text-sm text-white/65 mt-2">
                {isFr
                  ? 'Le plan gratuit inclut 3 imports Photo & 3 Polices personnalisées. Passez à un plan mensuel pour des imports illimités et des pièces chaque mois !'
                  : 'Free accounts include 3 free Photo uploads & 3 Custom Font uploads. Upgrade to a monthly plan for unlimited uploads, monthly coins, and full agency rights.'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {STUDIO_PLANS.map((plan) => {
                const isFree = plan.id === 'free';
                const featured = Boolean(plan.highlight);
                const isCurrent =
                  (isFree && !hasPaidStudioPlan) || (hasPaidStudioPlan && user.studioPlan?.plan_id === plan.id);
                return (
                  <div
                    key={plan.id}
                    className={`relative rounded-2xl p-6 flex flex-col border ${
                      featured
                        ? 'border-krown-orange bg-gradient-to-b from-krown-red/15 to-[#121216] shadow-glow'
                        : 'border-white/10 bg-[#141418]/90'
                    }`}
                  >
                    {plan.badge && (
                      <span className="absolute -top-3 left-6 px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-krown-red to-krown-orange text-white">
                        {plan.badge[language]}
                      </span>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-white">{plan.name[language]}</h3>
                      {isCurrent && user.signedIn && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                          {isFr ? 'Plan Actuel' : 'Active'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-white/60 mt-1">{plan.tagline[language]}</p>

                    <div className="my-5 pb-4 border-b border-white/10">
                      {isFree ? (
                        <p className="text-3xl font-extrabold text-emerald-400">
                          {isFr ? 'Gratuit' : 'Free'}
                          <span className="text-xs font-normal text-white/50 ml-1.5">/ {isFr ? 'mois' : 'month'}</span>
                        </p>
                      ) : (
                        <>
                          <p className="text-3xl font-extrabold text-krown-orange">
                            {isFr ? formatXaf(plan.xaf) : formatNaira(plan.ngn)}
                            <span className="text-xs font-normal text-white/50 ml-1">/ {isFr ? 'mois' : 'mo'}</span>
                          </p>
                          <p className="text-xs text-white/55 mt-1 flex items-center gap-1.5">
                            <Coins className="w-3.5 h-3.5 text-yellow-300" />
                            <span>
                              {plan.creditsPerMonth} {isFr ? 'pièces / mois' : 'coins / month'} ·{' '}
                              {isFr ? formatNaira(plan.ngn) : formatXaf(plan.xaf)}
                            </span>
                          </p>
                        </>
                      )}
                    </div>

                    <ul className="space-y-2.5 text-xs sm:text-sm text-white/80 flex-1">
                      {plan.perks[language].map((perk) => (
                        <li key={perk} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>

                    {isFree ? (
                      <button
                        type="button"
                        onClick={() => navigate('/editor/blank?w=1080&h=1080')}
                        className="mt-6 w-full min-h-[46px] rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-sm font-bold transition-colors"
                      >
                        {isFr ? 'Commencer Gratuitement' : 'Start Free Now'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          openCheckout({
                            product: plan.id as 'studio_creator' | 'studio_pro',
                            reason: isFr
                              ? `Débloquez ${plan.name.fr} (${plan.creditsPerMonth} pièces + imports photo & police illimités)`
                              : `Unlock ${plan.name.en} (${plan.creditsPerMonth} coins + unlimited photo & font uploads)`,
                          })
                        }
                        className={`mt-6 w-full min-h-[46px] rounded-xl text-sm font-bold transition-transform hover:scale-[1.02] ${
                          featured
                            ? 'bg-gradient-to-r from-krown-red to-krown-orange text-white shadow-glow'
                            : 'bg-krown-orange/20 hover:bg-krown-orange/30 border border-krown-orange/50 text-white'
                        }`}
                      >
                        {isFr ? `S’abonner · ${plan.name.fr}` : `Upgrade to ${plan.name.en}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

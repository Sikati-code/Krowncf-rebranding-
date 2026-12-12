import { motion } from 'framer-motion';
import { Link } from 'react-router';
import { Check, Coins, Eye, Infinity as InfinityIcon, Layers, Sparkles, Gift, Crown, Palette, Share2 } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { useLanguage } from '../contexts/LanguageContext';
import { useUser } from '../contexts/UserContext';
import { CREDIT_PACKS, STUDIO_PLANS, WELCOME_BONUS_COINS, formatNaira, formatXaf } from '../data/pricing';
import { useCheckout } from '../contexts/CheckoutContext';

export default function Pricing() {
  const { language, t } = useLanguage();
  const { user, hasPaidStudioPlan } = useUser();
  const { openCheckout } = useCheckout();
  const isFr = language === 'fr';

  const facts = [
    {
      icon: Gift,
      text: isFr
        ? `${WELCOME_BONUS_COINS} pièces de bienvenue OFFERTES automatiquement à la création du compte`
        : `${WELCOME_BONUS_COINS} FREE welcome coins granted automatically when you create an account`,
    },
    {
      icon: Share2,
      text: isFr
        ? 'Partagez à 1 personne = +1 pièce gratuite ! Cumulable sans limite.'
        : 'Share to 1 person = earn +1 free coin! Keep sharing to earn more.',
    },
    {
      icon: Sparkles,
      text: isFr
        ? 'Les designs marqués GRATUIT s’exportent à 0 pièce sans filigrane !'
        : 'All FREE designs & blank canvases export watermark-free for 0 coins!',
    },
    {
      icon: InfinityIcon,
      text: isFr
        ? 'Vos pièces sont synchronisées sur tous vos appareils et n’expirent jamais'
        : 'Your coins sync across all devices and never expire',
    },
    {
      icon: Layers,
      text: isFr
        ? '3 imports Photo + 3 Polices personnalisées gratuits dans le Studio (illimité avec un Plan Mensuel)'
        : '3 free Photo uploads & 3 free Custom Fonts in Studio (unlimited on Monthly Plans)',
    },
    { icon: Eye, text: t('pricing.previewFree') },
  ];

  return (
    <div className="min-h-screen bg-custom text-white overflow-x-hidden" style={{ backgroundImage: 'url(/assets/background.png)' }}>
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-krown-black/85 via-krown-black/95 to-krown-black" />
      <Header />
      <main className="relative z-10 pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-12 xl:px-20">
        <div className="max-w-6xl mx-auto">
          {/* Hero */}
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="text-center mb-10 sm:mb-14">
            <div className="inline-flex items-center gap-2 px-4 py-2 mb-4 glass rounded-full">
              <Coins className="w-4 h-4 text-krown-orange" aria-hidden="true" />
              <span className="text-sm text-white/80">
                {isFr ? 'Plus de Pièces, Moins Cher · Plans Krown Design Studio' : 'More Coins for Less · Krown Design Studio Plans'}
              </span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold mb-4">
              {isFr ? 'Tarifs & Plans Mensuels Studio' : 'Enticing Coin Packs & Studio Monthly Plans'}
            </h1>
            <p className="text-white/65 max-w-2xl mx-auto">
              {isFr
                ? 'Nous avons augmenté la valeur de chaque pack afin que vous obteniez jusqu’à 3× plus de pièces — plus des plans mensuels transparents pour Krown Design Studio.'
                : 'We boosted every coin pack so you get up to 3× more coins per purchase — plus transparent Krown Design Studio monthly plans with unlimited uploads.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {user.signedIn && (
                <span className="inline-flex items-center gap-2 rounded-full bg-yellow-400/10 border border-yellow-400/30 px-4 py-1.5 text-sm text-yellow-300 font-semibold">
                  <Coins className="w-4 h-4" aria-hidden="true" />
                  {t('packs.balance').replace('{count}', String(user.credits))}
                </span>
              )}
              {hasPaidStudioPlan && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 px-4 py-1.5 text-sm text-emerald-300 font-semibold">
                  <Crown className="w-4 h-4" />
                  {user.studioPlan?.plan_id === 'studio_pro' ? 'Studio Pro Active' : 'Studio Creator Active'}
                </span>
              )}
              <Link
                to="/earn"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-4 py-1.5 text-sm font-semibold text-white transition-colors"
              >
                <Gift className="w-4 h-4 text-yellow-300" />
                {isFr ? 'Gagner des Pièces Gratuites (+1 / partage)' : 'Earn Free Coins (+1 per share)'}
              </Link>
            </div>
          </motion.div>

          {/* SECTION 1: KROWN DESIGN STUDIO MONTHLY PLANS */}
          <div className="mb-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-krown-orange">
                  <Palette className="w-3.5 h-3.5" />
                  {isFr ? 'Abonnements Mensuels' : 'Krown Design Studio Monthly Plans'}
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold mt-1">
                  {isFr ? 'Ce que vous gagnez avec chaque Plan Mensuel' : 'What You Gain in Each Monthly Plan'}
                </h2>
              </div>
              <Link
                to="/studio"
                className="inline-flex items-center gap-2 text-sm font-semibold text-krown-orange hover:underline"
              >
                {isFr ? 'Ouvrir Krown Design Studio →' : 'Open Krown Design Studio →'}
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {STUDIO_PLANS.map((plan, i) => {
                const featured = Boolean(plan.highlight);
                const isFree = plan.id === 'free';
                const isCurrent =
                  (isFree && !hasPaidStudioPlan) || (hasPaidStudioPlan && user.studioPlan?.plan_id === plan.id);
                return (
                  <motion.div
                    key={plan.id}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, delay: 0.08 * i }}
                    className={`relative glass-card rounded-2xl p-6 flex flex-col ${
                      featured ? 'border-krown-orange/60 shadow-glow bg-gradient-to-b from-krown-red/10 to-black/60' : ''
                    }`}
                  >
                    {plan.badge && (
                      <span className="absolute -top-3 left-6 rounded-full bg-gradient-to-r from-krown-red to-krown-orange px-3 py-1 text-xs font-bold text-white shadow">
                        {plan.badge[language]}
                      </span>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-bold">{plan.name[language]}</h3>
                      {isCurrent && user.signedIn && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                          {isFr ? 'Actif' : 'Current'}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-white/60 mt-1">{plan.tagline[language]}</p>

                    <div className="mt-5 pb-5 border-b border-white/10">
                      {isFree ? (
                        <p className="text-3xl sm:text-4xl font-extrabold text-emerald-400">
                          {isFr ? 'Gratuit' : 'Free'}
                          <span className="text-sm font-normal text-white/50 ml-1.5">/ {isFr ? 'mois' : 'month'}</span>
                        </p>
                      ) : (
                        <>
                          <p className="text-3xl sm:text-4xl font-extrabold text-krown-orange">
                            {isFr ? formatXaf(plan.xaf) : formatNaira(plan.ngn)}
                            <span className="text-sm font-normal text-white/50 ml-1">/ {isFr ? 'mois' : 'mo'}</span>
                          </p>
                          <p className="text-xs text-white/50 mt-1">
                            {isFr ? formatNaira(plan.ngn) : formatXaf(plan.xaf)} •{' '}
                            <span className="text-yellow-300 font-semibold">
                              +{plan.creditsPerMonth} {isFr ? 'pièces/mois' : 'coins/month'}
                            </span>
                          </p>
                        </>
                      )}
                    </div>

                    <ul className="mt-5 space-y-2.5 text-sm text-white/80 flex-1">
                      {plan.perks[language].map((perk) => (
                        <li key={perk} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>

                    {isFree ? (
                      <Link
                        to="/studio"
                        className="mt-6 min-h-[48px] rounded-xl font-bold border border-white/25 bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
                      >
                        {isFr ? 'Démarrer dans le Studio' : 'Start Free in Studio'}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          openCheckout({
                            product: plan.id as 'studio_creator' | 'studio_pro',
                            reason: isFr
                              ? `Activez ${plan.name.fr} (${plan.creditsPerMonth} pièces + imports photo & police illimités)`
                              : `Activate ${plan.name.en} (${plan.creditsPerMonth} coins + unlimited photo & font uploads)`,
                          })
                        }
                        className={`mt-6 min-h-[48px] rounded-xl font-bold transition-transform hover:scale-[1.02] active:scale-[0.98] ${
                          featured
                            ? 'bg-gradient-to-r from-krown-red to-krown-orange text-white shadow-glow'
                            : 'border border-krown-orange/50 bg-krown-orange/15 hover:bg-krown-orange/25 text-white'
                        }`}
                      >
                        {isFr ? `Choisir ${plan.name.fr}` : `Get ${plan.name.en}`}
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* SECTION 2: ONE-TIME PAY-AS-YOU-GO COIN PACKS */}
          <div className="mb-12">
            <div className="mb-6">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-yellow-300">
                <Coins className="w-3.5 h-3.5" />
                {isFr ? 'Sans Abonnement · Pièces à Vie' : 'Pay-As-You-Go · Coins Never Expire'}
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold mt-1">
                {isFr ? 'Packs de Pièces Haute Valeur' : 'High-Value Coin Packs'}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {CREDIT_PACKS.map((pack, i) => {
                const featured = !!pack.highlight;
                const perCoinNgn = Math.round(pack.ngn / pack.credits);
                const perCoinXaf = pack.xaf ? Math.round(pack.xaf / pack.credits) : null;
                return (
                  <motion.div
                    key={pack.id}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, delay: 0.08 * i }}
                    className={`relative glass-card rounded-2xl p-6 flex flex-col ${featured ? 'border-krown-orange/50 shadow-glow' : ''}`}
                  >
                    {pack.badge && (
                      <span className="absolute -top-3 left-6 rounded-full bg-gradient-to-r from-krown-red to-krown-orange px-3 py-1 text-xs font-bold text-white">
                        {pack.badge[language]}
                      </span>
                    )}
                    <h3 className="text-xl font-bold">{pack.name[language]}</h3>
                    <p className="text-sm text-white/55 mt-1">{pack.blurb[language]}</p>
                    <div className="mt-5">
                      <p className="text-3xl sm:text-4xl font-bold text-krown-orange">
                        {isFr && pack.xaf ? formatXaf(pack.xaf) : formatNaira(pack.ngn)}
                      </p>
                      <p className="text-xs text-white/50 mt-1">
                        {isFr && perCoinXaf
                          ? `≈ ${perCoinXaf} FCFA / pièce (${formatNaira(pack.ngn)})`
                          : `≈ ₦${perCoinNgn} / coin${pack.xaf ? ` (${formatXaf(pack.xaf)})` : ''}`}
                      </p>
                    </div>
                    <ul className="mt-5 space-y-2 text-sm text-white/75 flex-1">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-krown-orange shrink-0" aria-hidden="true" />
                        {isFr ? `${pack.credits} pièces créditées instantanément` : `${pack.credits} coins credited instantly`}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-krown-orange shrink-0" aria-hidden="true" />
                        {t('packs.benefitClean')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-krown-orange shrink-0" aria-hidden="true" />
                        {t('packs.never')}
                      </li>
                    </ul>
                    <button
                      type="button"
                      onClick={() => openCheckout({ product: pack.id })}
                      className={`mt-6 min-h-[48px] rounded-xl font-bold transition-transform hover:scale-[1.02] active:scale-[0.98] ${
                        featured
                          ? 'bg-gradient-to-r from-krown-red to-krown-orange text-white'
                          : 'border border-white/25 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      {t('packs.buy')}
                    </button>
                  </motion.div>
                );
              })}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {facts.map((f) => (
              <div key={f.text} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/80">
                <f.icon className="w-5 h-5 text-krown-orange shrink-0" aria-hidden="true" />
                <span>{f.text}</span>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-white/50">{t('packs.paymentHint')}</p>
        </div>
      </main>
      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

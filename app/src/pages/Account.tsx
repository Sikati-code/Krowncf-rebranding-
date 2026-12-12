import { useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'framer-motion';
import {
  Coins,
  Download,
  Droplets,
  LogOut,
  Sparkles,
  UserRound,
  Bookmark,
  ShoppingBag,
  Trash2,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import Header from '../components/Header';
import Footer from '../components/Footer';
import LoginModal from '../components/LoginModal';
import PackStrip from '../components/PackStrip';
import { useCheckout } from '../contexts/CheckoutContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useUser } from '../contexts/UserContext';
import { CREDIT_PACKS } from '../data/pricing';

export default function Account() {
  const { language, t } = useLanguage();
  const { user, signOut, toggleBookmarkItem } = useUser();
  const [loginOpen, setLoginOpen] = useState(false);
  const { openCheckout } = useCheckout();
  const dateFmt = new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-GB', {
    dateStyle: 'medium',
  });

  return (
    <div
      className="min-h-screen bg-custom text-white overflow-x-hidden"
      style={{ backgroundImage: 'url(/assets/background.png)' }}
    >
      <Header />
      <main className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-12 xl:px-20">
        <div className="max-w-4xl mx-auto space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-4"
          >
            <span className="w-14 h-14 rounded-2xl bg-krown-red/20 flex items-center justify-center">
              <UserRound className="w-7 h-7 text-krown-red" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold truncate">
                {user.signedIn ? user.name : t('account.title')}
              </h1>
              <p className="text-sm text-white/50 truncate">
                {user.signedIn ? user.email : t('account.signedOut')}
              </p>
            </div>
          </motion.div>

          {!user.signedIn ? (
            <button
              type="button"
              onClick={() => setLoginOpen(true)}
              className="w-full min-h-[48px] rounded-xl bg-krown-red font-bold hover:bg-krown-red-dark transition-colors"
            >
              {t('account.signIn')}
            </button>
          ) : (
            <>
              {/* Credit balance */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 }}
                className="glass-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="flex-1">
                  <p className="text-sm text-white/50">{t('account.credits')}</p>
                  <p className="text-4xl font-bold text-krown-orange flex items-center gap-2">
                    <Coins className="w-8 h-8" aria-hidden="true" />
                    {user.credits}
                  </p>
                  <p className="text-xs text-white/40 mt-1">{t('packs.never')}</p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <Link
                    to="/earn"
                    className="min-h-[48px] px-5 rounded-xl bg-yellow-400/15 hover:bg-yellow-400/25 border border-yellow-400/40 text-yellow-300 font-bold flex items-center justify-center gap-2 text-sm transition-colors"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    {language === 'fr' ? 'Gagner des Pièces' : 'Earn Free Coins'}
                  </Link>
                  <button
                    type="button"
                    onClick={() => openCheckout({ reason: t('packs.reasonClean') })}
                    className="min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange font-bold hover:scale-[1.02] transition-transform"
                  >
                    {t('account.buyMore')}
                  </button>
                </div>
              </motion.div>

              <PackStrip
                onSelect={(id) => openCheckout({ reason: t('packs.reasonClean'), product: id })}
              />

              {/* Bookmarked Items from Live Backend */}
              <section id="bookmarks" className="glass-card rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bold flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-krown-red" />
                    {language === 'fr' ? 'Mes Favoris (Bookmarks)' : 'Bookmarked Designs'} (
                    {user.bookmarks.length})
                  </h2>
                  <Link
                    to="/designs/all"
                    className="text-xs text-krown-orange hover:underline"
                  >
                    {language === 'fr' ? 'Explorer plus →' : 'Browse catalog →'}
                  </Link>
                </div>
                {user.bookmarks.length === 0 ? (
                  <p className="text-sm text-white/50">
                    {language === 'fr'
                      ? "Vous n'avez pas encore enregistré de favoris."
                      : 'You have not bookmarked any designs yet.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {user.bookmarks.map((item) => (
                      <div
                        key={item.id}
                        className="group relative rounded-xl bg-white/5 border border-white/10 p-3 hover:border-krown-red/40 transition-colors"
                      >
                        <Link to={`/design/${item.id}`} className="block">
                          <div className="aspect-square bg-black/40 rounded-lg overflow-hidden mb-2 flex items-center justify-center p-1">
                            <img
                              src={item.preview_image}
                              alt={item.name}
                              loading="lazy"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <p className="text-xs font-semibold text-white truncate">{item.name}</p>
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleBookmarkItem(item).then((r) => toast.success(r.message))
                          }
                          aria-label="Remove bookmark"
                          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white/70 hover:bg-red-600 hover:text-white flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Purchased Items from Live Backend */}
              <section id="purchases" className="glass-card rounded-2xl p-6">
                <h2 className="font-bold mb-4 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-krown-orange" />
                  {language === 'fr' ? 'Designs Achetés & Téléchargés' : 'Purchased & Owned Designs'}{' '}
                  ({user.purchasedItems.length})
                </h2>
                {user.purchasedItems.length === 0 ? (
                  <p className="text-sm text-white/50">
                    {language === 'fr'
                      ? 'Aucun design acheté pour le moment.'
                      : 'No purchased designs recorded yet.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {user.purchasedItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl bg-white/5 border border-white/10 p-3 hover:border-krown-orange/40 transition-colors flex flex-col gap-2"
                      >
                        <Link to={`/design/${item.id}`} className="block">
                          <div className="aspect-square bg-black/40 rounded-lg overflow-hidden mb-2 flex items-center justify-center p-1">
                            <img
                              src={item.preview_image}
                              alt={item.name}
                              loading="lazy"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <p className="text-xs font-semibold text-white truncate">{item.name}</p>
                        </Link>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                          <Link
                            to={`/editor/${item.id}`}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-krown-orange hover:text-white transition-colors"
                          >
                            <Wand2 className="w-3 h-3" />
                            {language === 'fr' ? 'Éditer' : 'Edit'}
                          </Link>
                          <Link
                            to={`/design/${item.id}`}
                            className="text-[11px] text-white/60 hover:text-white transition-colors"
                          >
                            {language === 'fr' ? 'Fichier →' : 'Files →'}
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Download history */}
              <section className="glass-card rounded-2xl p-6">
                <h2 className="font-bold mb-4">{t('account.history')}</h2>
                {user.downloadHistory.length === 0 ? (
                  <p className="text-sm text-white/50">
                    {t('account.noDownloads')}{' '}
                    <Link to="/#categories" className="text-krown-orange hover:underline">
                      {t('account.browse')}
                    </Link>
                  </p>
                ) : (
                  <ul className="divide-y divide-white/5">
                    {user.downloadHistory.slice(0, 30).map((d) => (
                      <li
                        key={`${d.designId}-${d.downloadedAt}`}
                        className="flex items-center gap-3 py-2.5 text-sm"
                      >
                        {d.watermarked ? (
                          <Droplets
                            className="w-4 h-4 text-white/40 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <Sparkles
                            className="w-4 h-4 text-yellow-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <Link
                          to={`/design/${d.designId}`}
                          className="flex-1 min-w-0 truncate hover:text-krown-orange"
                        >
                          {d.title}
                        </Link>
                        <span className="text-xs text-white/40 shrink-0">
                          {d.watermarked ? t('account.watermarked') : t('account.clean')} ·{' '}
                          {dateFmt.format(new Date(d.downloadedAt))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {user.ownedDesigns.length > 0 && (
                  <p className="mt-4 text-xs text-white/40 flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    {t('account.owned').replace('{count}', String(user.ownedDesigns.length))}
                  </p>
                )}
              </section>

              {/* Server-Backed Credit Transaction Ledger (Synced across all devices) */}
              {user.ledger && user.ledger.length > 0 && (
                <section className="glass-card rounded-2xl p-6">
                  <h2 className="font-bold mb-4 flex items-center gap-2">
                    <Coins className="w-4 h-4 text-yellow-400" />
                    {language === 'fr' ? 'Historique des Crédits (Synchronisé)' : 'Credit Transaction Ledger (Synced)'}
                  </h2>
                  <ul className="divide-y divide-white/5 text-sm">
                    {user.ledger.slice(0, 20).map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <span className="font-medium text-white block truncate">
                            {entry.reason === 'welcome_credit'
                              ? language === 'fr'
                                ? 'Crédit de bienvenue'
                                : 'Welcome Credit'
                              : entry.reason === 'purchase'
                                ? language === 'fr'
                                  ? 'Achat de crédits'
                                  : 'Credit Pack Purchase'
                                : entry.reason === 'download'
                                  ? language === 'fr'
                                    ? 'Téléchargement de design'
                                    : 'Design Download'
                                  : entry.reason === 'activity_reward'
                                    ? language === 'fr'
                                      ? 'Récompense d’activité'
                                      : 'Activity Reward'
                                    : entry.reason}
                          </span>
                          <span className="text-[11px] text-white/40">{entry.created_at}</span>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`font-bold ${
                              entry.delta >= 0 ? 'text-emerald-400' : 'text-krown-orange'
                            }`}
                          >
                            {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                          </span>
                          <span className="block text-[11px] text-white/40">
                            {language === 'fr' ? 'Solde' : 'Balance'}: {entry.balance_after}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Credit Pack Purchases */}
              {user.purchases.length > 0 && (
                <section className="glass-card rounded-2xl p-6">
                  <h2 className="font-bold mb-4">{t('account.purchases')}</h2>
                  <ul className="divide-y divide-white/5 text-sm">
                    {user.purchases.map((p) => (
                      <li key={p.purchasedAt} className="flex justify-between py-2.5">
                        <span>
                          {CREDIT_PACKS.find((c) => c.id === p.packId)?.name[language] ?? p.packId}
                        </span>
                        <span className="text-white/50">
                          +{p.credits} · {dateFmt.format(new Date(p.purchasedAt))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-2 min-h-[44px] text-sm text-white/50 hover:text-white transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                {t('account.signOut')}
              </button>
            </>
          )}
        </div>
      </main>
      <Footer />
      <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
}

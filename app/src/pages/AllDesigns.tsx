import { Link, useSearchParams, useParams } from 'react-router';
import { motion, AnimatePresence } from 'framer-motion';
import { logos } from '../data/logos';
import { useLanguage } from '../contexts/LanguageContext';
import { useUser } from '../contexts/UserContext';
import {
  Sparkles,
  X,
  Send,
  Phone,
  Mail,
  Search,
  Bookmark,
  Download,
  Loader2,
  Images,
  Crown,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { CardShareButton } from '../components/WhatsAppShareButton';
import WhatsAppShareSheet from '../components/WhatsAppShareSheet';
import { useShareItems } from '../hooks/use-share-items';
import { findShareable } from '../lib/og';
import {
  fetchAllLiveItems,
  fetchSearchResults,
  submitLiveInquiry,
  type LiveMediaItem,
} from '../lib/liveApi';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Breadcrumbs from '../components/Breadcrumbs';

export default function AllDesigns() {
  const { language, t } = useLanguage();
  const { isBookmarked, toggleBookmarkItem } = useUser();
  const share = useShareItems();
  const [searchParams, setSearchParams] = useSearchParams();
  const routeParams = useParams();

  const initialQuery = searchParams.get('q') || routeParams.searchName || '';
  const initialType =
    (searchParams.get('type') as 'name' | 'tags') ||
    (routeParams.searchType === 'tags' ? 'tags' : 'name');
  const initialTab = searchParams.get('tab') === 'logos' ? 'logos' : 'catalog';

  const [activeTab, setActiveTab] = useState<'catalog' | 'logos'>(initialTab);
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [searchType, setSearchType] = useState<'name' | 'tags'>(initialType);

  const [items, setItems] = useState<LiveMediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    brandName: '',
    email: '',
    phone: '',
    description: '',
    targetAudience: '',
    brandColors: '',
    logoType: '',
    brandValue: '',
  });

  useEffect(() => {
    const qParam = searchParams.get('q') || routeParams.searchName || '';
    const tParam =
      (searchParams.get('type') as 'name' | 'tags') ||
      (routeParams.searchType === 'tags' ? 'tags' : 'name');
    setSearchInput(qParam);
    setActiveQuery(qParam);
    setSearchType(tParam);
  }, [searchParams, routeParams.searchName, routeParams.searchType]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPage(1);

    const load = async () => {
      if (activeQuery.trim()) {
        const [byPrimary, bySecondary] = await Promise.all([
          fetchSearchResults(activeQuery, searchType, 1),
          fetchSearchResults(activeQuery, searchType === 'name' ? 'tags' : 'name', 1),
        ]);
        if (cancelled) return;
        const combined: LiveMediaItem[] = [...byPrimary];
        for (const item of bySecondary) {
          if (!combined.some((i) => String(i.id) === String(item.id))) {
            combined.push(item);
          }
        }
        setItems(combined);
        setHasMore(byPrimary.length >= 12);
      } else {
        const res = await fetchAllLiveItems(1);
        if (cancelled) return;
        setItems(res);
        setHasMore(res.length >= 12);
      }
      setLoading(false);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [activeQuery, searchType]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    setActiveQuery(q);
    if (q) {
      setSearchParams({ q, type: searchType });
    } else {
      setSearchParams({});
    }
  };

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    const more = activeQuery.trim()
      ? await fetchSearchResults(activeQuery, searchType, nextPage)
      : await fetchAllLiveItems(nextPage);
    setPage(nextPage);
    if (more.length > 0) {
      setItems((prev) => {
        const seen = new Set(prev.map((i) => String(i.id)));
        const unique = more.filter((m) => !seen.has(String(m.id)));
        return [...prev, ...unique];
      });
    }
    setHasMore(more.length >= 12);
    setLoadingMore(false);
  };

  const handleBookmark = async (e: React.MouseEvent, item: LiveMediaItem) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await toggleBookmarkItem(item);
    if (res.status === 'signin') toast.info(res.message);
    else if (res.status === 'success') toast.success(res.message);
    else toast.error(res.message);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    const res = await submitLiveInquiry({
      type: 'logo',
      source: 'AllDesigns Logo Questionnaire',
      ...formData,
    });
    setIsSubmitting(false);
    if (res.status === 'success') {
      setIsSubmitted(true);
      toast.success(res.message || 'Logo request sent to Info@krowncf.com!');
      setFormData({
        brandName: '',
        email: '',
        phone: '',
        description: '',
        targetAudience: '',
        brandColors: '',
        logoType: '',
        brandValue: '',
      });
    } else {
      toast.error(res.message);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-krown-black via-krown-dark/50 to-krown-black">
      <Header />
      <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-20 pt-28 sm:pt-32 pb-12">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <Breadcrumbs className="mb-4" items={[{ label: t('nav.allDesigns') }]} />
              <p className="mb-2 text-sm uppercase tracking-wider text-krown-red">
                Krown Creative Factory
              </p>
              <h1 className="text-4xl sm:text-5xl font-bold text-white mb-2">
                {activeQuery
                  ? language === 'fr'
                    ? `Résultats pour "${activeQuery}"`
                    : `Search: "${activeQuery}"`
                  : language === 'fr'
                    ? 'Tous les Designs'
                    : 'All Designs & Brand Logos'}
              </h1>
              <p className="text-white/60 text-lg">
                {activeTab === 'catalog'
                  ? language === 'fr'
                    ? 'Explorez et téléchargez nos fichiers PSD, flyers, PNGs, polices et illustrations'
                    : 'Browse and download our complete catalog of PSD flyers, PNGs, fonts, and templates'
                  : language === 'fr'
                    ? `${logos.length} logos de marques créatifs`
                    : `${logos.length} creative brand logos`}
              </p>
            </div>

            {/* Tab Switcher */}
            <div className="inline-flex p-1.5 rounded-2xl bg-white/5 border border-white/10 self-start">
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === 'catalog'
                    ? 'bg-krown-red text-white shadow-glow'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Images className="w-4 h-4" />
                {language === 'fr' ? 'Catalogue de Designs' : 'Design Catalog'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('logos')}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === 'logos'
                    ? 'bg-krown-red text-white shadow-glow'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Crown className="w-4 h-4" />
                {language === 'fr' ? `Logos de Marques (${logos.length})` : `Brand Logos (${logos.length})`}
              </button>
            </div>
          </div>

          {activeTab === 'catalog' ? (
            <>
              {/* Search & Filter Bar */}
              <form onSubmit={handleSearchSubmit} className="mb-8 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/40" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={
                      language === 'fr'
                        ? 'Rechercher un design, flyer, police, PNG...'
                        : 'Search flyers, PNGs, church designs, fonts, tags...'
                    }
                    className="w-full h-12 pl-12 pr-10 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-white/35 focus:outline-none focus:border-krown-red/60"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setActiveQuery('');
                        setSearchParams({});
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/40 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <select
                  value={searchType}
                  onChange={(e) => setSearchType(e.target.value as 'name' | 'tags')}
                  className="h-12 px-4 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-krown-red/60"
                >
                  <option value="name" className="bg-krown-dark">
                    {language === 'fr' ? 'Par Nom' : 'By Name'}
                  </option>
                  <option value="tags" className="bg-krown-dark">
                    {language === 'fr' ? 'Par Tag' : 'By Tag'}
                  </option>
                </select>
                <button
                  type="submit"
                  className="h-12 px-6 rounded-xl bg-krown-red hover:bg-krown-red-dark text-white font-semibold transition-colors"
                >
                  {language === 'fr' ? 'Rechercher' : 'Search'}
                </button>
              </form>

              {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div
                      key={i}
                      className="glass-card rounded-2xl overflow-hidden animate-pulse border border-white/5"
                    >
                      <div className="aspect-square bg-white/5" />
                      <div className="p-4 space-y-2">
                        <div className="h-4 w-3/4 bg-white/10 rounded" />
                        <div className="h-3 w-1/2 bg-white/10 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="glass-card rounded-2xl p-12 text-center border border-white/10">
                  <p className="text-lg text-white/70 mb-4">
                    {language === 'fr'
                      ? `Aucun design trouvé pour "${activeQuery}".`
                      : `No designs found matching "${activeQuery}".`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setActiveQuery('');
                      setSearchParams({});
                    }}
                    className="px-6 py-2.5 bg-krown-red rounded-full text-sm font-semibold text-white"
                  >
                    {language === 'fr' ? 'Afficher tous les designs' : 'Show All Designs'}
                  </button>
                </div>
              ) : (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.4 }}
                    className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6"
                  >
                    {items.map((item, idx) => {
                      const bookmarked = isBookmarked(item.id);
                      return (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35, delay: (idx % 12) * 0.03 }}
                          className="group relative glass-card rounded-2xl overflow-hidden border border-white/10 hover:border-krown-red/40 hover:scale-[1.02] transition-all"
                        >
                          <Link to={`/design/${item.id}`} className="block">
                            <div
                              onContextMenu={(e) => e.preventDefault()}
                              className="relative aspect-square bg-zinc-900/90 flex items-center justify-center p-3 overflow-hidden select-none"
                            >
                              <img
                                src={item.preview_image || '/assets/KCF Logo Rebrand Main.jpg'}
                                alt={item.name}
                                loading={idx < 8 ? 'eager' : 'lazy'}
                                decoding="async"
                                draggable={false}
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  if (!img.dataset.fallbackApplied) {
                                    img.dataset.fallbackApplied = '1';
                                    img.src = '/assets/KCF Logo Rebrand Main.jpg';
                                  }
                                }}
                                className="w-full h-full object-contain rounded-xl group-hover:scale-105 transition-transform duration-300"
                              />
                              <span
                                className={`absolute top-3 left-3 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-md border ${
                                  item.is_free
                                    ? 'bg-emerald-500/85 border-emerald-300/50 text-white'
                                    : 'bg-black/75 border-krown-orange/50 text-krown-orange'
                                }`}
                              >
                                {item.is_free
                                  ? language === 'fr'
                                    ? 'GRATUIT'
                                    : 'FREE'
                                  : language === 'fr'
                                    ? '1 CRÉDIT'
                                    : '1 CREDIT'}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => void handleBookmark(e, item)}
                                aria-label="Bookmark"
                                className={`absolute top-3 right-3 w-9 h-9 rounded-full backdrop-blur-md flex items-center justify-center transition-colors z-10 ${
                                  bookmarked
                                    ? 'bg-krown-red text-white'
                                    : 'bg-black/50 text-white/70 hover:bg-krown-red hover:text-white'
                                }`}
                              >
                                <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-current' : ''}`} />
                              </button>
                            </div>
                            <div className="p-4">
                              <h3 className="text-base font-bold text-white truncate mb-1 group-hover:text-krown-red transition-colors">
                                {item.name}
                              </h3>
                              <div className="flex items-center justify-between text-xs text-white/45">
                                <span className="truncate">{item.date_added || 'Krown Creative'}</span>
                                <span className="text-krown-orange font-medium">
                                  {language === 'fr' ? 'Voir →' : 'View →'}
                                </span>
                              </div>
                            </div>
                          </Link>
                          <CardShareButton
                            label={t('share.cardAria').replace('{title}', item.name)}
                            onClick={() =>
                              share.shareDesign({
                                id: String(item.id),
                                trackId: String(item.id),
                                title: item.name,
                                line: 'Krown Creative Factory',
                                image: item.preview_image,
                              })
                            }
                            onPrepare={() =>
                              share.prepare({
                                id: String(item.id),
                                trackId: String(item.id),
                                title: item.name,
                                line: 'Krown Creative Factory',
                                image: item.preview_image,
                              })
                            }
                          />
                        </motion.div>
                      );
                    })}
                  </motion.div>

                  {hasMore && (
                    <div className="mt-10 text-center">
                      <button
                        type="button"
                        onClick={() => void handleLoadMore()}
                        disabled={loadingMore}
                        className="inline-flex items-center gap-2 px-8 py-3.5 bg-krown-red text-white font-semibold rounded-full hover:bg-krown-red-dark transition-all hover:shadow-glow disabled:opacity-50"
                      >
                        {loadingMore ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{language === 'fr' ? 'Chargement...' : 'Loading more...'}</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-4 h-4" />
                            <span>{language === 'fr' ? 'Charger plus de designs' : 'Load More Designs'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          ) : (
            /* Brand Logos Grid */
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5 }}
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6"
            >
              {logos.map((logo, index) => (
                <motion.div
                  key={logo.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: index * 0.05 }}
                  className="group relative"
                >
                  <Link to={`/design/logo-${logo.id}`} className="block">
                    <div className="glass-card rounded-2xl p-4 hover:scale-105 transition-transform cursor-pointer border border-white/10 hover:border-krown-red/30">
                      <div className="bg-white aspect-square flex items-center justify-center mb-3 rounded-xl">
                        <img
                          src={logo.image}
                          alt={logo.name}
                          className="w-full h-full object-contain max-h-[120px]"
                        />
                      </div>
                      <h3 className="text-sm font-bold text-white truncate mb-1">{logo.name}</h3>
                      <p className="text-xs text-white/60 truncate">{logo.industry}</p>
                    </div>
                  </Link>
                  <CardShareButton
                    label={t('share.cardAria').replace('{title}', logo.name)}
                    onClick={() => {
                      const item = findShareable(`logo-${logo.id}`, language);
                      if (item) share.shareDesign(item);
                    }}
                    onPrepare={() => {
                      const item = findShareable(`logo-${logo.id}`, language);
                      if (item) share.prepare(item);
                    }}
                  />
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* Need Branding CTA Section */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="mt-16"
          >
            <div className="glass-card rounded-3xl p-8 sm:p-12 border border-krown-red/20 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-krown-red/10 rounded-full blur-[100px] pointer-events-none" />
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-krown-orange/10 rounded-full blur-[80px] pointer-events-none" />

              <div className="relative z-10 text-center">
                <motion.div
                  animate={{ rotate: [0, 5, -5, 0] }}
                  transition={{ duration: 3, repeat: Infinity }}
                  className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-krown-red to-krown-red-dark mb-6"
                >
                  <Sparkles className="w-8 h-8 text-white" />
                </motion.div>

                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white mb-4">
                  {language === 'fr' ? "Besoin d'un logo personnalisé ?" : 'Need a Custom Logo?'}
                </h2>

                <p className="text-base sm:text-lg text-white/60 mb-8 max-w-2xl mx-auto">
                  {language === 'fr'
                    ? 'Laissez nos experts créer une identité de marque unique qui se démarque. Transformez votre vision en réalité.'
                    : 'Let our experts create a unique brand identity that stands out. Transform your vision into reality.'}
                </p>

                <motion.button
                  type="button"
                  onClick={() => setIsPopupOpen(true)}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.98 }}
                  animate={{
                    backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'],
                  }}
                  transition={{
                    duration: 3,
                    repeat: Infinity,
                    ease: 'linear',
                  }}
                  className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-krown-red to-krown-orange text-white font-semibold rounded-xl hover:shadow-glow transition-all"
                  style={{ backgroundSize: '200% auto' }}
                >
                  <Sparkles className="w-5 h-5" />
                  {language === 'fr' ? 'Commencer Votre Projet' : 'Start Your Project'}
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Questionnaire Popup */}
      <AnimatePresence>
        {isPopupOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsPopupOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg max-h-[90vh] overflow-y-auto glass-card p-6 border border-krown-red/20 rounded-2xl pointer-events-auto"
              >
                {!isSubmitted ? (
                  <>
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-3">
                        <img
                          src="/assets/KCF Logo Rebrand Main.jpg"
                          alt="Krown"
                          className="w-10 h-10"
                        />
                        <div>
                          <div className="text-sm font-bold text-white">Need Branding?</div>
                          <div className="text-xs text-white/50">Let's Work Together</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsPopupOpen(false)}
                        className="p-2 text-white/60 hover:text-white transition-colors"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <p className="text-xs text-white/60 mb-6">
                      Tell us about your brand, and we'll create something amazing for you.
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1.5">
                          What is your Brand Name?
                        </label>
                        <input
                          type="text"
                          name="brandName"
                          value={formData.brandName}
                          onChange={handleChange}
                          placeholder="e.g., Royal Events"
                          className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                          required
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-white/70 mb-1.5">
                            Your Email *
                          </label>
                          <input
                            type="email"
                            name="email"
                            value={formData.email}
                            onChange={handleChange}
                            placeholder="you@example.com"
                            className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-white/70 mb-1.5">
                            Phone / WhatsApp *
                          </label>
                          <input
                            type="tel"
                            name="phone"
                            value={formData.phone}
                            onChange={handleChange}
                            placeholder="+237 / +234..."
                            className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1.5">
                          Brief description of what the Brand does
                        </label>
                        <textarea
                          name="description"
                          value={formData.description}
                          onChange={handleChange}
                          placeholder="We are an event planning company specializing in weddings and corporate events..."
                          rows={3}
                          className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30 resize-none"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1.5">
                          Target audience
                        </label>
                        <input
                          type="text"
                          name="targetAudience"
                          value={formData.targetAudience}
                          onChange={handleChange}
                          placeholder="e.g., Young professionals, ages 25-40, middle to upper income"
                          className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1.5">
                          Any Brand color in mind?
                        </label>
                        <input
                          type="text"
                          name="brandColors"
                          value={formData.brandColors}
                          onChange={handleChange}
                          placeholder="e.g., Royal blue and gold, or open to suggestions"
                          className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1.5">
                          Logo type (Icon, Text or Initials)
                        </label>
                        <select
                          name="logoType"
                          value={formData.logoType}
                          onChange={handleChange}
                          className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all"
                          required
                        >
                          <option value="" className="bg-krown-dark">
                            Select logo type
                          </option>
                          <option value="icon" className="bg-krown-dark">
                            Icon
                          </option>
                          <option value="text" className="bg-krown-dark">
                            Text
                          </option>
                          <option value="initials" className="bg-krown-dark">
                            Initials
                          </option>
                          <option value="combination" className="bg-krown-dark">
                            Combination
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-white/70 mb-1.5">
                          Brand value (what do you want the audience to see or feel?)
                        </label>
                        <textarea
                          name="brandValue"
                          value={formData.brandValue}
                          onChange={handleChange}
                          placeholder="I want people to feel luxury, trust, and elegance when they see my logo..."
                          rows={2}
                          className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30 resize-none"
                          required
                        />
                      </div>

                      <motion.button
                        type="submit"
                        disabled={isSubmitting}
                        whileHover={{ scale: isSubmitting ? 1 : 1.02, boxShadow: '0 0 20px rgba(220, 38, 38, 0.4)' }}
                        whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
                        className="w-full py-3 bg-gradient-to-r from-krown-red via-krown-red-dark to-krown-red text-white text-sm font-semibold rounded-lg border border-krown-red/30 hover:border-krown-red/50 transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-60"
                        style={{ backgroundSize: '200% auto' }}
                      >
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        {isSubmitting ? 'Sending to Info@krowncf.com...' : 'Submit Request'}
                      </motion.button>
                    </form>

                    <div className="mt-6 pt-4 border-t border-white/10">
                      <p className="text-xs text-white/50 mb-3 text-center">
                        For branding inquiries, email us at info@krowncf.com
                      </p>
                      <div className="flex gap-2">
                        <a
                          href="tel:+2348136804699"
                          className="flex-1 flex items-center justify-center gap-2 py-2 text-xs text-white/60 hover:text-white hover:bg-white/5 rounded-lg transition-all"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          Call
                        </a>
                        <a
                          href="mailto:info@krowncf.com"
                          className="flex-1 flex items-center justify-center gap-2 py-2 text-xs text-white/60 hover:text-white hover:bg-white/5 rounded-lg transition-all"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Email
                        </a>
                      </div>
                    </div>
                  </>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-center py-8"
                  >
                    <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-krown-red to-krown-red-dark flex items-center justify-center">
                      <Send className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="text-lg font-bold text-white mb-2">Thank You!</h3>
                    <p className="text-sm text-white/60">We'll get back to you within 24 hours</p>
                  </motion.div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <Footer />
      <WhatsAppShareSheet item={share.item} onClose={share.close} />
    </div>
  );
}

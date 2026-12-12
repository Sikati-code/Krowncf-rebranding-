import { useParams, Link, useLocation } from 'react-router';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Star,
  Download,
  TrendingUp,
  Sparkles,
  Phone,
  Mail,
  Bookmark,
  Loader2,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import { categories } from '../data/categories';
import { useLanguage } from '../contexts/LanguageContext';
import { useUser } from '../contexts/UserContext';
import { CardShareButton } from '../components/WhatsAppShareButton';
import WhatsAppShareSheet from '../components/WhatsAppShareSheet';
import { useShareItems } from '../hooks/use-share-items';
import { findShareable } from '../lib/og';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Breadcrumbs from '../components/Breadcrumbs';
import {
  fetchCategoryItems,
  fetchCollectionItems,
  categoryNameToSlug,
  parseLiveTags,
  type LiveMediaItem,
  type LiveCategory,
} from '../lib/liveApi';

export default function CategoryPage({ isCollection = false }: { isCollection?: boolean }) {
  const params = useParams();
  const location = useLocation();
  const rawSlug = params.slug || params.categoryName || params.collectionName || '';
  const collectionMode = isCollection || location.pathname.startsWith('/collection');

  const { language, t } = useLanguage();
  const { isBookmarked, toggleBookmarkItem } = useUser();
  const share = useShareItems();

  const normalizedSlug = categoryNameToSlug(rawSlug);
  const category = !collectionMode
    ? categories.find((c) => c.slug === rawSlug || c.slug === normalizedSlug)
    : undefined;

  const [liveItems, setLiveItems] = useState<LiveMediaItem[]>([]);
  const [moreCategories, setMoreCategories] = useState<LiveCategory[]>([]);
  const [resolvedTitle, setResolvedTitle] = useState<string>('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('newest');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPage(1);
    setLiveItems([]);

    const run = async () => {
      if (collectionMode) {
        const res = await fetchCollectionItems(rawSlug, 1);
        if (cancelled) return;
        setLiveItems(res.items);
        setMoreCategories(res.moreCategories);
        setResolvedTitle(res.dbCollectionName.trim());
        setHasMore(res.items.length >= 12);
      } else {
        const res = await fetchCategoryItems(category?.slug || rawSlug, 1);
        if (cancelled) return;
        setLiveItems(res.items);
        setMoreCategories(res.moreCategories);
        setResolvedTitle(res.dbCategoryName.trim());
        setHasMore(res.items.length >= 12);
      }
      setLoading(false);
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [rawSlug, collectionMode, category?.slug]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    const res = collectionMode
      ? await fetchCollectionItems(rawSlug, nextPage)
      : await fetchCategoryItems(category?.slug || rawSlug, nextPage);
    setPage(nextPage);
    if (res.items.length > 0) {
      setLiveItems((prev) => {
        const seen = new Set(prev.map((i) => String(i.id)));
        const added = res.items.filter((i) => !seen.has(String(i.id)));
        return [...prev, ...added];
      });
    }
    setHasMore(res.items.length >= 12);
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

  if (!category && !collectionMode && !loading && liveItems.length === 0) {
    return (
      <div className="min-h-screen bg-krown-black flex items-center justify-center">
        <Header />
        <div className="text-center">
          <h1 className="text-2xl font-bold text-white mb-4">
            {language === 'fr' ? 'Catégorie introuvable' : 'Category not found'}
          </h1>
          <Link to="/categories" className="text-krown-red hover:underline">
            {t('nav.categories')}
          </Link>
        </div>
      </div>
    );
  }

  // Fallback static designs only when the live database returned 0 items for a category
  const filteredStaticDesigns = (category?.designs || [])
    .filter((design) => {
      if (filter === 'trending') return design.isTrending;
      if (filter === 'new') return design.isNew;
      return true;
    })
    .sort((a, b) => {
      if (sort === 'newest') return b.id.localeCompare(a.id);
      if (sort === 'popular') return b.downloads - a.downloads;
      return 0;
    });

  const sortedLiveItems = [...liveItems].sort((a, b) => {
    if (sort === 'newest') return Number(b.id) - Number(a.id);
    return 0;
  });

  const pageTitle = category
    ? language === 'fr'
      ? category.nameFr
      : category.name
    : resolvedTitle || decodeURIComponent(rawSlug).replace(/-/g, ' ');

  const pageDescription = category
    ? language === 'fr'
      ? category.descriptionFr
      : category.description
    : collectionMode
      ? language === 'fr'
        ? 'Collection exclusive de ressources créatives Krown Creative Factory'
        : 'Curated bundle of premium creative resources from Krown Creative Factory'
      : '';

  return (
    <div className="min-h-screen bg-gradient-to-b from-krown-black via-krown-dark/50 to-krown-black">
      <Header />
      <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-20 pt-28 sm:pt-32 pb-8">
        <div className="max-w-7xl mx-auto">
          <Breadcrumbs
            className="mb-4"
            items={[
              {
                label: collectionMode
                  ? language === 'fr'
                    ? 'Collections'
                    : 'Collections'
                  : t('nav.categories'),
                to: '/categories',
              },
              { label: pageTitle },
            ]}
          />

          {/* Category / Collection Header */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mb-8"
          >
            <div className="flex items-center gap-4 mb-4">
              {category?.icon ? (
                <span className="text-5xl">{category.icon}</span>
              ) : (
                <span className="w-14 h-14 rounded-2xl bg-krown-red/20 flex items-center justify-center">
                  <Layers className="w-7 h-7 text-krown-red" />
                </span>
              )}
              <div>
                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white mb-2">
                  {pageTitle}
                </h1>
                {pageDescription && (
                  <p className="text-base sm:text-lg text-white/80">{pageDescription}</p>
                )}
              </div>
            </div>
            <p className="text-sm text-white/60">
              {liveItems.length > 0
                ? `${liveItems.length}${hasMore ? '+' : ''} ${language === 'fr' ? 'designs disponibles' : 'designs loaded'}`
                : category
                  ? `${category.itemCount} ${language === 'fr' ? 'designs disponibles' : 'designs available'}`
                  : ''}
            </p>
          </motion.div>

          {/* Filter & Sort */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="flex flex-wrap gap-4 mb-8"
          >
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-4 py-2 rounded-lg transition-all ${
                  filter === 'all'
                    ? 'bg-krown-red text-white'
                    : 'bg-white/10 text-white/70 hover:bg-white/20'
                }`}
              >
                {language === 'fr' ? 'Tous' : 'All'}
              </button>
              <button
                type="button"
                onClick={() => setFilter('trending')}
                className={`px-4 py-2 rounded-lg transition-all ${
                  filter === 'trending'
                    ? 'bg-krown-red text-white'
                    : 'bg-white/10 text-white/70 hover:bg-white/20'
                }`}
              >
                {language === 'fr' ? 'Tendance' : 'Trending'}
              </button>
              <button
                type="button"
                onClick={() => setFilter('new')}
                className={`px-4 py-2 rounded-lg transition-all ${
                  filter === 'new'
                    ? 'bg-krown-red text-white'
                    : 'bg-white/10 text-white/70 hover:bg-white/20'
                }`}
              >
                {language === 'fr' ? 'Nouveau' : 'New'}
              </button>
            </div>
            <select
              onChange={(e) => setSort(e.target.value)}
              value={sort}
              className="px-4 py-2 rounded-lg bg-white/10 text-white border border-white/10 focus:outline-none focus:border-krown-red/50"
            >
              <option value="newest" className="bg-krown-dark">
                {language === 'fr' ? 'Plus récent' : 'Newest'}
              </option>
              <option value="popular" className="bg-krown-dark">
                {language === 'fr' ? 'Populaire' : 'Popular'}
              </option>
            </select>
          </motion.div>

          {/* Loading Skeleton */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="glass-card rounded-xl overflow-hidden animate-pulse border border-white/5"
                >
                  <div className="aspect-[4/5] bg-white/5" />
                  <div className="p-4 space-y-2">
                    <div className="h-4 w-3/4 bg-white/10 rounded" />
                    <div className="h-3 w-1/2 bg-white/10 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : sortedLiveItems.length > 0 ? (
            <>
              {/* Live Database Items Grid */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.2 }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
              >
                {sortedLiveItems.map((item, index) => {
                  const bookmarked = isBookmarked(item.id);
                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, delay: (index % 12) * 0.04 }}
                      className="group relative glass-card rounded-xl overflow-hidden hover:scale-[1.03] transition-transform border border-white/10 hover:border-krown-red/40"
                    >
                      <Link to={`/design/${item.id}`} className="block cursor-pointer">
                        <div
                          onContextMenu={(e) => e.preventDefault()}
                          className="relative aspect-[4/4] bg-zinc-900/90 flex items-center justify-center p-3 overflow-hidden select-none"
                        >
                          <img
                            src={item.preview_image || '/assets/KCF Logo Rebrand Main.jpg'}
                            alt={item.name}
                            loading={index < 8 ? 'eager' : 'lazy'}
                            decoding="async"
                            draggable={false}
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (!img.dataset.fallbackApplied) {
                                img.dataset.fallbackApplied = '1';
                                img.src = '/assets/KCF Logo Rebrand Main.jpg';
                              }
                            }}
                            className="w-full h-full object-contain rounded-lg group-hover:scale-105 transition-transform duration-300"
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
                            aria-label="Bookmark item"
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
                          <h3 className="font-bold text-white mb-1 truncate group-hover:text-krown-red transition-colors">
                            {item.name}
                          </h3>
                          <div className="flex justify-between items-center text-xs text-white/50 mb-2">
                            <span className="truncate">{item.date_added || pageTitle}</span>
                            <span className="text-krown-orange font-medium">
                              {language === 'fr' ? 'Télécharger →' : 'Download →'}
                            </span>
                          </div>
                          {item.tags && (
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {parseLiveTags(item.tags)
                                .slice(0, 3)
                                .map((tag) => (
                                  <span
                                    key={tag}
                                    className="text-[10px] bg-white/5 px-2 py-0.5 rounded-full text-white/60"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                            </div>
                          )}
                        </div>
                      </Link>
                      <CardShareButton
                        label={t('share.cardAria').replace('{title}', item.name)}
                        onClick={() =>
                          share.shareDesign({
                            id: String(item.id),
                            trackId: String(item.id),
                            title: item.name,
                            line: pageTitle,
                            image: item.preview_image,
                          })
                        }
                        onPrepare={() =>
                          share.prepare({
                            id: String(item.id),
                            trackId: String(item.id),
                            title: item.name,
                            line: pageTitle,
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
                        <span>{language === 'fr' ? 'Charger plus de designs' : 'Load More Items'}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </>
          ) : (
            /* Fallback Static Designs Grid */
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
            >
              {filteredStaticDesigns.map((design, index) => (
                <motion.div
                  key={design.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: index * 0.05 }}
                  className="group relative glass-card rounded-xl overflow-hidden hover:scale-105 transition-transform"
                >
                  <Link to={`/design/${design.id}`} className="block cursor-pointer">
                    <div className="design-image-wrapper light-bg aspect-[4/5] flex items-center justify-center p-4">
                      <img
                        src={design.image}
                        alt={language === 'fr' ? design.titleFr : design.title}
                        className="w-full h-full object-contain design-image-shadow"
                      />
                    </div>
                    <div className="p-4">
                      <h3 className="font-bold text-white mb-1">
                        {language === 'fr' ? design.titleFr : design.title}
                      </h3>
                      <div className="flex justify-between text-sm text-white/60 mb-2">
                        <span className="flex items-center gap-1">
                          <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                          {design.rating}
                        </span>
                        <span className="flex items-center gap-1">
                          <Download className="w-4 h-4" />
                          {design.downloads}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        {design.isTrending && (
                          <span className="text-xs bg-red-500 px-2 py-1 rounded-full flex items-center gap-1">
                            <TrendingUp className="w-3 h-3" />
                            {language === 'fr' ? 'Tendance' : 'Trending'}
                          </span>
                        )}
                        {design.isNew && (
                          <span className="text-xs bg-green-500 px-2 py-1 rounded-full flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            {language === 'fr' ? 'Nouveau' : 'New'}
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                  <CardShareButton
                    label={t('share.cardAria').replace(
                      '{title}',
                      language === 'fr' ? design.titleFr : design.title,
                    )}
                    onClick={() => {
                      const item = findShareable(design.id, language);
                      if (item) share.shareDesign(item);
                    }}
                    onPrepare={() => {
                      const item = findShareable(design.id, language);
                      if (item) share.prepare(item);
                    }}
                  />
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* Related Categories / Collections */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-12"
          >
            <h2 className="text-2xl font-bold text-white mb-4">
              {collectionMode
                ? language === 'fr'
                  ? 'Autres Collections'
                  : 'More Collections'
                : language === 'fr'
                  ? 'Catégories Connexes'
                  : 'Related Categories'}
            </h2>
            <div className="flex flex-wrap gap-3">
              {moreCategories.length > 0
                ? moreCategories.map((rel) => (
                    <Link
                      key={rel.id}
                      to={collectionMode ? `/collection/${rel.slug}` : `/categories/${rel.slug}`}
                      className="px-4 py-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors text-white flex items-center gap-2.5 border border-white/10"
                    >
                      {rel.image && (
                        <img
                          src={rel.image}
                          alt={rel.name}
                          className="w-6 h-6 rounded-md object-cover"
                        />
                      )}
                      <span>{rel.name.trim()}</span>
                    </Link>
                  ))
                : category?.relatedCategories.map((relatedSlug) => {
                    const related = categories.find((c) => c.slug === relatedSlug);
                    return related ? (
                      <Link
                        key={related.id}
                        to={`/categories/${related.slug}`}
                        className="px-4 py-2 bg-white/10 rounded-lg hover:bg-white/20 transition-colors text-white flex items-center gap-2"
                      >
                        <span>{related.icon}</span>
                        {language === 'fr' ? related.nameFr : related.name}
                      </Link>
                    ) : null;
                  })}
            </div>
          </motion.div>

          {/* Back to Categories */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="mt-8"
          >
            <Link
              to="/categories"
              className="inline-flex items-center gap-2 text-krown-red hover:text-krown-orange transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {language === 'fr' ? 'Retour aux Catégories' : 'Back to All Categories'}
            </Link>
          </motion.div>

          {/* Contact Info Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="mt-12 p-6 glass-card rounded-xl"
          >
            <h3 className="text-xl font-bold text-white mb-4">
              {language === 'fr' ? "Besoin d'aide ?" : 'Need Help?'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="font-bold text-white mb-2 flex items-center gap-2">
                  <Phone className="w-4 h-4 text-krown-red" />
                  {language === 'fr' ? 'Appelez-nous' : 'Call Us'}
                </p>
                <a
                  href="tel:+2348136804699"
                  className="block text-white/60 hover:text-krown-red transition-colors"
                >
                  🇳🇬 +234 813 680 4699 (Nigeria)
                </a>
                <a
                  href="tel:+237680200704"
                  className="block text-white/60 hover:text-krown-red transition-colors"
                >
                  🇨🇲 +237 680 20 07 04 (Cameroon)
                </a>
              </div>
              <div>
                <p className="font-bold text-white mb-2 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-krown-red" />
                  {language === 'fr' ? 'Envoyez-nous un email' : 'Email Us'}
                </p>
                <a
                  href="mailto:info@krowncf.com"
                  className="block text-white/60 hover:text-krown-red transition-colors"
                >
                  info@krowncf.com
                </a>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
      <Footer />
      <WhatsAppShareSheet item={share.item} onClose={share.close} />
    </div>
  );
}

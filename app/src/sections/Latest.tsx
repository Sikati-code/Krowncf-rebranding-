import { motion, useInView } from 'framer-motion';
import { useRef, useState, useEffect } from 'react';
import { Link } from 'react-router';
import { Sparkles, ShoppingCart, Download, Eye, Bookmark, TrendingUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useCart } from '../contexts/CartContext';
import { useUser } from '../contexts/UserContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  fetchLatestItems,
  fetchPopularItems,
  fetchAllLiveItems,
  parseLiveTags,
  type LiveMediaItem,
} from '../lib/liveApi';

export default function Latest() {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: '-100px' });
  const { addToCart } = useCart();
  const { isBookmarked, toggleBookmarkItem } = useUser();
  const { language } = useLanguage();

  const [tab, setTab] = useState<'latest' | 'popular'>('latest');
  const [latestItems, setLatestItems] = useState<LiveMediaItem[]>([]);
  const [popularItems, setPopularItems] = useState<LiveMediaItem[]>([]);
  const [extraItems, setExtraItems] = useState<LiveMediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([fetchLatestItems(), fetchPopularItems(), fetchAllLiveItems(1)])
      .then(([latest, popular, page1]) => {
        if (cancelled) return;
        // Combine latest (4) + page 1 of all items so we show a rich grid of 8-12 fresh designs
        const combinedLatest: LiveMediaItem[] = [...latest];
        for (const item of page1) {
          if (!combinedLatest.some((i) => String(i.id) === String(item.id))) {
            combinedLatest.push(item);
          }
        }
        setLatestItems(combinedLatest.slice(0, 8));
        setPopularItems(popular);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLoadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    const more = await fetchAllLiveItems(nextPage);
    setPage(nextPage);
    setExtraItems((prev) => {
      const existingIds = new Set([
        ...latestItems.map((i) => String(i.id)),
        ...popularItems.map((i) => String(i.id)),
        ...prev.map((i) => String(i.id)),
      ]);
      const unique = more.filter((m) => !existingIds.has(String(m.id)));
      return [...prev, ...unique];
    });
    setLoadingMore(false);
  };

  const handleAddToCart = (e: React.MouseEvent, item: LiveMediaItem) => {
    e.preventDefault();
    e.stopPropagation();
    addToCart({
      id: String(item.id),
      name: item.name,
      category: item.tags?.split(',')[0]?.trim() || 'Design',
      image: item.preview_image,
    });
    toast.success(language === 'fr' ? 'Ajouté au panier' : 'Added to cart');
  };

  const handleBookmark = async (e: React.MouseEvent, item: LiveMediaItem) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await toggleBookmarkItem(item);
    if (res.status === 'signin') {
      toast.info(res.message);
    } else if (res.status === 'success') {
      toast.success(res.message);
    } else {
      toast.error(res.message);
    }
  };

  const baseList = tab === 'latest' ? latestItems : popularItems;
  const displayedItems = [...baseList, ...extraItems];

  return (
    <section id="latest" className="relative py-20 sm:py-28 lg:py-32">
      <div className="absolute inset-0 bg-gradient-to-b from-krown-black via-krown-dark/30 to-krown-black" />

      <div className="relative z-10 w-full px-4 sm:px-6 lg:px-12 xl:px-20">
        <div className="max-w-7xl mx-auto" ref={ref}>
          {/* Section Header */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.6 }}
            className="text-center mb-10 sm:mb-14"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 mb-4 sm:mb-6 glass rounded-full">
              <motion.div
                animate={{ rotate: [0, 360] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
              >
                <Sparkles className="w-4 h-4 text-krown-red" />
              </motion.div>
              <span className="text-sm text-white/70">
                {language === 'fr' ? 'Nouveautés & Populaires' : 'Fresh Arrivals & Trending'}
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-4">
              {tab === 'latest'
                ? language === 'fr'
                  ? 'Derniers Designs'
                  : 'Latest Items'
                : language === 'fr'
                  ? 'Designs Populaires'
                  : 'Popular Items'}
            </h2>
            <p className="text-base sm:text-lg text-white/50 max-w-2xl mx-auto px-4 mb-8">
              {language === 'fr'
                ? 'Explorez nos créations les plus récentes et les fichiers les plus téléchargés de notre catalogue.'
                : 'Stay ahead of the curve with our newest design additions and most downloaded creative assets.'}
            </p>

            {/* Tab Switcher */}
            <div className="inline-flex p-1.5 rounded-full bg-white/5 border border-white/10">
              <button
                type="button"
                onClick={() => setTab('latest')}
                className={`flex items-center gap-2 px-5 py-2 rounded-full text-sm font-medium transition-all ${
                  tab === 'latest'
                    ? 'bg-krown-red text-white shadow-glow'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                {language === 'fr' ? 'Plus Récents' : 'Latest Releases'}
              </button>
              <button
                type="button"
                onClick={() => setTab('popular')}
                className={`flex items-center gap-2 px-5 py-2 rounded-full text-sm font-medium transition-all ${
                  tab === 'popular'
                    ? 'bg-krown-red text-white shadow-glow'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <TrendingUp className="w-4 h-4" />
                {language === 'fr' ? 'Plus Populaires' : 'Most Popular'}
              </button>
            </div>
          </motion.div>

          {/* Items Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="glass-card rounded-2xl overflow-hidden animate-pulse border border-white/5"
                >
                  <div className="aspect-[4/4] bg-white/5" />
                  <div className="p-4 space-y-2">
                    <div className="h-3 w-1/3 bg-white/10 rounded" />
                    <div className="h-4 w-3/4 bg-white/10 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {displayedItems.map((item, idx) => {
                const bookmarked = isBookmarked(item.id);
                const tags = parseLiveTags(item.tags);
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: (idx % 8) * 0.04 }}
                    whileHover={{ y: -6 }}
                    className="group glass-card rounded-2xl overflow-hidden border border-white/10 hover:border-krown-red/40 transition-all"
                  >
                    <Link to={`/design/${item.id}`} className="block">
                      <div className="relative aspect-square bg-black/50 overflow-hidden flex items-center justify-center p-2">
                        <img
                          src={item.preview_image}
                          alt={item.name}
                          loading="lazy"
                          className="w-full h-full object-contain rounded-xl group-hover:scale-105 transition-transform duration-500"
                        />

                        {/* Badges */}
                        <div className="absolute top-3 left-3 flex gap-1.5">
                          <span className="px-2.5 py-0.5 bg-krown-red/90 backdrop-blur-sm text-white text-[10px] font-bold rounded-full">
                            {tab === 'popular' && idx < 8 ? 'POPULAR' : 'NEW'}
                          </span>
                        </div>

                        {/* Bookmark button */}
                        <button
                          type="button"
                          onClick={(e) => void handleBookmark(e, item)}
                          aria-label="Bookmark design"
                          className={`absolute top-3 right-3 w-9 h-9 rounded-full backdrop-blur-md flex items-center justify-center transition-colors ${
                            bookmarked
                              ? 'bg-krown-red text-white'
                              : 'bg-black/50 text-white/70 hover:bg-krown-red hover:text-white'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-current' : ''}`} />
                        </button>

                        {/* Hover Actions */}
                        <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-3">
                          <span className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white hover:bg-krown-red transition-colors">
                            <Eye className="w-4 h-4" />
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleAddToCart(e, item)}
                            className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white hover:bg-krown-red transition-colors"
                            aria-label="Add to cart"
                          >
                            <ShoppingCart className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="p-4">
                        <div className="text-xs text-krown-red mb-1 truncate">
                          {tags[0] ? `#${tags[0]}` : 'Creative Asset'}
                        </div>
                        <h3 className="text-base font-semibold text-white mb-2 group-hover:text-krown-red transition-colors truncate">
                          {item.name}
                        </h3>
                        <div className="flex items-center justify-between text-xs text-white/40">
                          <span className="truncate">{item.date_added || 'Ready to download'}</span>
                          <span className="text-krown-orange font-medium group-hover:translate-x-0.5 transition-transform">
                            {language === 'fr' ? 'Voir →' : 'View →'}
                          </span>
                        </div>
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Load More / Browse All */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="flex flex-wrap items-center justify-center gap-4 mt-10 sm:mt-12"
          >
            <button
              type="button"
              onClick={() => void handleLoadMore()}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 px-6 py-3 border border-white/20 text-white font-medium rounded-full hover:bg-white/5 hover:border-krown-red/50 transition-all duration-300 disabled:opacity-50"
            >
              {loadingMore ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {language === 'fr' ? 'Charger Plus de Designs' : 'Load More Designs'}
            </button>
            <Link
              to="/designs/all"
              className="inline-flex items-center gap-2 px-6 py-3 bg-krown-red text-white font-medium rounded-full hover:bg-krown-red-dark transition-all duration-300 hover:shadow-glow"
            >
              {language === 'fr' ? 'Voir Tout le Catalogue' : 'Browse Full Catalog'}
            </Link>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

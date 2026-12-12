import { useParams, Link, useNavigate, useSearchParams } from 'react-router';
import { useEffect, useState } from 'react';
import {
  Star,
  Download,
  TrendingUp,
  Sparkles,
  ArrowLeft,
  Bookmark,
  Loader2,
  FileArchive,
  Calendar,
  Tag,
  Coins,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import { categories } from '../data/categories';
import { logos } from '../data/logos';
import { useLanguage } from '../contexts/LanguageContext';
import { useUser } from '../contexts/UserContext';
import { useCheckout } from '../contexts/CheckoutContext';
import DownloadButton from '../components/DownloadButton';
import LoginModal from '../components/LoginModal';
import LiveItemPaymentModal from '../components/LiveItemPaymentModal';
import PackStrip from '../components/PackStrip';
import WhatsAppShareButton from '../components/WhatsAppShareButton';
import WhatsAppShareSheet from '../components/WhatsAppShareSheet';
import WhatsAppIcon from '../components/icons/WhatsAppIcon';
import { useShareItems, useShareCount } from '../hooks/use-share-items';
import { useDocumentMeta } from '../hooks/use-document-meta';
import { findShareable, ogFor } from '../lib/og';
import { downloadDesign } from '../lib/watermark';
import {
  extractLiveItemId,
  fetchLiveItemDetail,
  downloadLiveMediaItem,
  LiveDownloadError,
  categoryNameToSlug,
  collectionNameToSlug,
  parseLiveTags,
  type LiveMediaItemDetail,
  type LiveMediaItem,
} from '../lib/liveApi';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Breadcrumbs from '../components/Breadcrumbs';

export default function DesignDetail() {
  const params = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawParam = params.id || params.itemName || '';
  const { language, t } = useLanguage();
  const { openCheckout } = useCheckout();
  const {
    user,
    isBookmarked,
    toggleBookmarkItem,
    isItemPurchased,
    recordLivePurchase,
    recordDownload,
  } = useUser();

  const liveId = extractLiveItemId(rawParam);

  const [liveData, setLiveData] = useState<{
    item: LiveMediaItemDetail;
    relatedItems: LiveMediaItem[];
  } | null>(null);
  const [liveLoading, setLiveLoading] = useState(Boolean(liveId));
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [downloadingSource, setDownloadingSource] = useState(false);
  const [downloadingFreeWatermark, setDownloadingFreeWatermark] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [loginOpen, setLoginOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  useEffect(() => {
    if (!liveId) {
      setLiveData(null);
      setLiveLoading(false);
      return;
    }
    let cancelled = false;
    setLiveLoading(true);
    setActiveImageIdx(0);
    fetchLiveItemDetail(liveId)
      .then((res) => {
        if (!cancelled) setLiveData(res);
      })
      .finally(() => {
        if (!cancelled) setLiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [liveId]);

  // Handle Monetbil return `?success=200`
  useEffect(() => {
    if (searchParams.get('success') === '200' && liveData?.item) {
      const ref = searchParams.get('payment_ref') || `monetbil_${Date.now()}`;
      void recordLivePurchase(
        {
          id: liveData.item.id,
          name: liveData.item.name,
          tags: liveData.item.tags,
          description: liveData.item.description,
          preview_image: liveData.item.images[0] || '',
          date_added: liveData.item.date_added,
        },
        ref,
      ).then(() => {
        toast.success(
          language === 'fr'
            ? 'Paiement confirmé ! Vous pouvez maintenant télécharger ce fichier.'
            : 'Payment verified! You can now download your file.',
        );
        searchParams.delete('success');
        setSearchParams(searchParams, { replace: true });
      });
    }
  }, [searchParams, liveData, recordLivePurchase, language, setSearchParams]);

  const share = useShareItems();
  const staticShareable = findShareable(rawParam, language);
  const shareable = liveData?.item
    ? {
        id: String(liveData.item.id),
        trackId: String(liveData.item.id),
        title: liveData.item.name,
        line: liveData.item.category || liveData.item.collection || 'Krown Creative Factory',
        image: liveData.item.images[0] || '',
      }
    : staticShareable;

  const shareCount = useShareCount(shareable?.trackId ?? '');
  useDocumentMeta(ogFor(rawParam, language));

  const { prepare } = share;
  const shareImage = shareable?.image;
  useEffect(() => {
    if (!shareable || !shareImage) return;
    const timer = window.setTimeout(() => prepare(shareable), 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per design
  }, [rawParam, shareImage, prepare]);

  if (liveLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-krown-black via-krown-dark/50 to-krown-black">
        <Header />
        <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-20 pt-32 pb-20">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 animate-pulse">
            <div className="aspect-square rounded-2xl bg-white/5 border border-white/10" />
            <div className="space-y-4">
              <div className="h-10 w-3/4 bg-white/10 rounded-xl" />
              <div className="h-5 w-1/3 bg-white/10 rounded-lg" />
              <div className="h-32 w-full bg-white/5 rounded-xl" />
              <div className="h-14 w-full bg-white/10 rounded-xl" />
            </div>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  // Render Live Database Item if found
  if (liveData?.item) {
    const { item, relatedItems } = liveData;
    const isFreeDesign = Boolean(item.is_free) || item.credit_cost === 0;
    const isOwned = isItemPurchased(item.id) || user.ownedDesigns.includes(String(item.id));
    const hasCoin = user.credits > 0;
    const bookmarked = isBookmarked(item.id);
    const images = item.images?.length ? item.images : ['/assets/logo.png'];
    const currentImage = images[activeImageIdx] || images[0];
    const tags = parseLiveTags(item.tags);

    const summaryItem: LiveMediaItem = {
      id: item.id,
      name: item.name,
      tags: item.tags,
      description: item.description,
      preview_image: images[0] || '',
      date_added: item.date_added,
      is_free: isFreeDesign,
      credit_cost: isFreeDesign ? 0 : 1,
    };

    const handleLiveSourceDownload = async () => {
      if (downloadingSource) return;

      // 1. Always require sign-in so downloads & balances stay tied to an account
      if (!user.signedIn) {
        toast.info(
          language === 'fr'
            ? 'Veuillez vous connecter ou créer un compte pour télécharger ce design (1 crédit offert à l’inscription !).'
            : 'Please sign in or create an account to download this design (5 free welcome coins on signup!).',
        );
        setLoginOpen(true);
        return;
      }

      // 2. Free category / free design -> 0 credits required; Paid design -> requires owned or >= 1 credit
      if (!isFreeDesign && !isOwned && !hasCoin) {
        toast.info(
          language === 'fr'
            ? '1 crédit (pièce) est nécessaire pour télécharger ce design. Achetez un pack de crédits.'
            : '1 credit (coin) is required to download this design. Purchase a credit pack to continue.',
        );
        openCheckout({ reason: t('packs.reasonClean'), product: 'single' });
        return;
      }

      setDownloadingSource(true);
      setDownloadProgress(5);
      try {
        const dlRes = await downloadLiveMediaItem({
          userId: user.liveUserId || user.id || 'none',
          itemId: item.id,
          itemName: item.name,
          fileType: item.fileType || 'zip',
          onProgress: (pct) => setDownloadProgress(pct),
        });

        // Update local balance from authoritative server header
        recordDownload(String(item.id), item.name, isFreeDesign, dlRes.credits);

        toast.success(
          isFreeDesign
            ? language === 'fr'
              ? `Design gratuit "${item.name}" téléchargé (0 crédit débité) !`
              : `Downloaded free design "${item.name}" (0 credits charged)!`
            : language === 'fr'
              ? `Téléchargement de "${item.name}" terminé !`
              : `Downloaded "${item.name}" successfully!`,
        );
      } catch (err) {
        if (err instanceof LiveDownloadError) {
          if (err.code === 'signin_required') {
            setLoginOpen(true);
          } else if (err.code === 'insufficient_credits') {
            toast.info(err.message);
            openCheckout({ reason: t('packs.reasonClean'), product: 'single' });
          } else {
            toast.error(err.message);
          }
        } else {
          console.warn('Source download failed:', err);
          toast.error(
            language === 'fr'
              ? 'Échec du téléchargement du fichier. Veuillez réessayer.'
              : 'Download failed. Please try again.',
          );
        }
      } finally {
        setDownloadingSource(false);
        setDownloadProgress(0);
      }
    };

    const handleFreeWatermarkedDownload = async () => {
      if (downloadingFreeWatermark || !currentImage) return;
      setDownloadingFreeWatermark(true);
      try {
        await downloadDesign({
          imageUrl: currentImage,
          title: item.name,
          designId: String(item.id),
          mode: 'watermarked',
        });
        toast.success(
          language === 'fr'
            ? 'Image gratuite téléchargée avec le logo Krown Creative Factory au centre !'
            : 'Free download complete (centered Krown Creative Factory watermark)!',
        );
      } catch (err) {
        console.warn('Free watermarked download error:', err);
        toast.error(
          language === 'fr'
            ? 'Impossible de préparer le téléchargement gratuit. Essayez dans le Studio.'
            : 'Could not prepare free download. Try opening in Studio.',
        );
      } finally {
        setDownloadingFreeWatermark(false);
      }
    };

    const handleOpenInStudio = () => {
      // PosterMyWall flow: anyone can start customizing for FREE right away.
      // Payment (1 credit) is only requested when exporting the final watermark-free flyer.
      navigate(`/editor/${item.id}`);
    };

    const handleToggleBookmark = async () => {
      const res = await toggleBookmarkItem(summaryItem);
      if (res.status === 'signin') {
        setLoginOpen(true);
      } else if (res.status === 'success') {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    };

    const categoryLabel = (item.category || item.collection || 'Designs').trim();
    const categoryLink = item.category
      ? `/categories/${categoryNameToSlug(item.category)}`
      : item.collection
        ? `/collection/${collectionNameToSlug(item.collection)}`
        : '/designs/all';

    return (
      <div className="min-h-screen bg-gradient-to-b from-krown-black via-krown-dark/50 to-krown-black">
        <Header />
        <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-20 pt-28 sm:pt-32 pb-12">
          <div className="max-w-7xl mx-auto">
            <Breadcrumbs
              className="mb-6"
              items={[
                { label: categoryLabel, to: categoryLink },
                { label: item.name },
              ]}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
              {/* Left - Protected On-Page Watermarked Image Viewer + Carousel Thumbnails */}
              <div className="space-y-4">
                <div
                  onContextMenu={(e) => e.preventDefault()}
                  className="relative glass-card rounded-2xl p-4 sm:p-6 min-h-[380px] sm:min-h-[460px] flex items-center justify-center border border-white/10 bg-zinc-900/90 overflow-hidden select-none"
                >
                  <img
                    src={currentImage}
                    alt={item.name}
                    draggable={false}
                    className="w-full h-auto max-h-[500px] object-contain rounded-xl pointer-events-none select-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleToggleBookmark()}
                    aria-label="Bookmark"
                    className={`absolute top-4 right-4 z-10 w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center transition-all ${
                      bookmarked
                        ? 'bg-krown-red text-white shadow-glow'
                        : 'bg-black/60 text-white/80 hover:bg-krown-red hover:text-white'
                    }`}
                  >
                    <Bookmark className={`w-5 h-5 ${bookmarked ? 'fill-current' : ''}`} />
                  </button>
                </div>

                {images.length > 1 && (
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {images.map((imgUrl, idx) => (
                      <button
                        key={imgUrl + idx}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        className={`w-20 h-20 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                          activeImageIdx === idx
                            ? 'border-krown-red scale-105 shadow-glow'
                            : 'border-white/10 opacity-60 hover:opacity-100'
                        }`}
                      >
                        <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Right - Item Details & Actions */}
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <Link
                    to={categoryLink}
                    className="px-3 py-1 rounded-full bg-krown-red/20 border border-krown-red/40 text-krown-red text-xs font-semibold hover:bg-krown-red hover:text-white transition-colors"
                  >
                    {categoryLabel}
                  </Link>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      isFreeDesign
                        ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                        : 'bg-krown-orange/20 border border-krown-orange/40 text-krown-orange'
                    }`}
                  >
                    {isFreeDesign
                      ? language === 'fr'
                        ? 'GRATUIT (0 CRÉDIT)'
                        : 'FREE (0 CREDITS)'
                      : isOwned
                        ? language === 'fr'
                          ? 'DÉJÀ DÉBLOQUÉ'
                          : 'UNLOCKED'
                        : language === 'fr'
                          ? '1 CRÉDIT (PIÈCE)'
                          : '1 CREDIT (COIN)'}
                  </span>
                  {item.fileType && (
                    <span className="px-3 py-1 rounded-full bg-white/10 text-white/80 text-xs font-mono uppercase">
                      .{item.fileType.replace(/^\./, '')}
                    </span>
                  )}
                </div>

                <h1 className="text-3xl sm:text-4xl font-bold text-white mb-3">{item.name}</h1>

                {item.description && (
                  <p className="text-white/70 text-sm sm:text-base leading-relaxed mb-5">
                    {item.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-5 text-sm text-white/60 mb-6">
                  <span className="flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-krown-red" />
                    {Number(item.download_count || 0).toLocaleString()}{' '}
                    {language === 'fr' ? 'téléchargements' : 'downloads'}
                  </span>
                  {item.date_added && (
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-krown-orange" />
                      {item.date_added}
                    </span>
                  )}
                  {shareCount > 0 && (
                    <span className="flex items-center gap-1 text-[#25D366]/80">
                      <WhatsAppIcon className="w-4 h-4" />
                      {shareCount === 1
                        ? t('share.countOne')
                        : t('share.count').replace('{count}', String(shareCount))}
                    </span>
                  )}
                </div>

                {/* File Specifications Card */}
                <div className="bg-white/5 rounded-xl p-4 mb-6 border border-white/10">
                  <h3 className="font-bold text-white mb-3 flex items-center gap-2">
                    <FileArchive className="w-4 h-4 text-krown-red" />
                    {language === 'fr' ? 'Détails du Fichier' : 'Design Specifications'}
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-sm text-white/60">
                    <span>
                      {language === 'fr' ? 'Format source :' : 'Source Format:'}{' '}
                      <strong className="text-white uppercase">
                        {item.fileType || 'PSD / ZIP'}
                      </strong>
                    </span>
                    <span>
                      {language === 'fr' ? 'Catégorie :' : 'Category:'}{' '}
                      <strong className="text-white">{categoryLabel}</strong>
                    </span>
                    <span>
                      {language === 'fr' ? 'Coût :' : 'Cost:'}{' '}
                      <strong className={isFreeDesign ? 'text-emerald-400' : 'text-krown-orange'}>
                        {isFreeDesign
                          ? language === 'fr'
                            ? 'Gratuit (0 crédit)'
                            : 'Free (0 Credits)'
                          : isOwned
                            ? language === 'fr'
                              ? 'Débloqué (Téléchargement libre)'
                              : 'Unlocked (Free Re-download)'
                            : language === 'fr'
                              ? '1 Crédit'
                              : '1 Credit'}
                      </strong>
                    </span>
                    <span>
                      {language === 'fr' ? 'Licence :' : 'License:'}{' '}
                      <strong className="text-white">
                        {language === 'fr' ? 'Commerciale & Personnelle' : 'Commercial & Personal'}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Primary Download / Edit in Studio Actions */}
                <div className="mb-6 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={handleOpenInStudio}
                      className="min-h-[52px] w-full px-4 py-3.5 bg-gradient-to-r from-krown-red to-krown-orange text-white font-bold rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-transform flex items-center justify-center gap-2 text-sm sm:text-base shadow-glow"
                    >
                      <Wand2 className="w-5 h-5 shrink-0" />
                      <span>
                        {language === 'fr'
                          ? isOwned || isFreeDesign
                            ? 'Éditer dans le Studio'
                            : 'Personnaliser Gratuitement'
                          : isOwned || isFreeDesign
                            ? 'Edit in Studio'
                            : 'Customize Free in Studio'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleLiveSourceDownload()}
                      disabled={downloadingSource}
                      className="min-h-[52px] w-full px-4 py-3.5 bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-sm sm:text-base disabled:opacity-70"
                    >
                      {downloadingSource ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                          <span>
                            {language === 'fr' ? 'Téléchargement' : 'Downloading'}{' '}
                            {downloadProgress > 0 ? `${downloadProgress}%` : '...'}
                          </span>
                        </>
                      ) : !user.signedIn ? (
                        <>
                          <Download className="w-5 h-5 shrink-0" />
                          <span>
                            {isFreeDesign
                              ? language === 'fr'
                                ? 'Télécharger (.zip)'
                                : 'Download File (Free)'
                              : language === 'fr'
                                ? 'Télécharger (1 Crédit)'
                                : 'Download Source (1 Credit)'}
                          </span>
                        </>
                      ) : isFreeDesign ? (
                        <>
                          <Download className="w-5 h-5 shrink-0" />
                          <span>
                            {language === 'fr'
                              ? `Télécharger (.${(item.fileType || 'zip').replace(/^\./, '')})`
                              : `Download (.${(item.fileType || 'zip').replace(/^\./, '')})`}
                          </span>
                        </>
                      ) : isOwned ? (
                        <>
                          <Download className="w-5 h-5 shrink-0" />
                          <span>
                            {language === 'fr'
                              ? `Télécharger Source (.${(item.fileType || 'zip').replace(/^\./, '')})`
                              : `Download Source (.${(item.fileType || 'zip').replace(/^\./, '')})`}
                          </span>
                        </>
                      ) : hasCoin ? (
                        <>
                          <Coins className="w-5 h-5 text-yellow-300 shrink-0" />
                          <span>
                            {language === 'fr'
                              ? `Télécharger (.${(item.fileType || 'zip').replace(/^\./, '')})`
                              : `Download Source (1 Credit)`}
                          </span>
                        </>
                      ) : (
                        <>
                          <Coins className="w-5 h-5 text-yellow-300 shrink-0" />
                          <span>
                            {language === 'fr'
                              ? 'Acheter des Crédits'
                              : 'Get Credits'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {!isFreeDesign && !isOwned && (
                    <button
                      type="button"
                      disabled={downloadingFreeWatermark}
                      onClick={() => void handleFreeWatermarkedDownload()}
                      className="min-h-[46px] w-full px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/15 text-white/90 font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 text-xs sm:text-sm disabled:opacity-60"
                    >
                      {downloadingFreeWatermark ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Download className="w-4 h-4 shrink-0 text-white/70" />
                      )}
                      <span>
                        {language === 'fr'
                          ? 'Télécharger Gratuitement (Avec Logo KrownCF au centre)'
                          : 'Free Download (With Centered KrownCF Watermark)'}
                      </span>
                    </button>
                  )}

                  <p className="text-xs text-white/50 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-krown-orange shrink-0" />
                    {isFreeDesign || isOwned
                      ? language === 'fr'
                        ? 'Personnalisez les textes, polices, couleurs et photos directement sur le site et exportez en PNG, JPG ou PDF prêt à imprimer.'
                        : 'Customize text, fonts, colors & photos right in your browser, then export high-res PNG, JPG, or Print-Ready PDF.'
                      : language === 'fr'
                        ? 'Modifiez textes, polices, couleurs et photos gratuitement dans le Studio — payez 1 crédit uniquement au moment d’exporter sans filigrane.'
                        : 'Customize text, fonts, colors & photos for free in Studio — pay 1 credit only when you’re ready to export without watermark.'}
                  </p>

                  {shareable && (
                    <WhatsAppShareButton
                      label={t('share.button')}
                      onClick={() => share.shareDesign(shareable)}
                    />
                  )}

                  <PackStrip
                    onSelect={(packId) => openCheckout({ reason: t('packs.reasonClean'), product: packId })}
                  />
                </div>

                {/* Tags */}
                {tags.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-white/40 mb-2">
                      <Tag className="w-3.5 h-3.5" />
                      <span>{language === 'fr' ? 'Mots-clés' : 'Tags'}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {tags.map((tg) => (
                        <Link
                          key={tg}
                          to={`/designs/all?q=${encodeURIComponent(tg)}&type=tags`}
                          className="bg-white/5 hover:bg-krown-red/20 border border-white/10 hover:border-krown-red/40 px-3 py-1 rounded-full text-xs text-white/70 hover:text-white transition-colors"
                        >
                          #{tg}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Related Items from Live DB */}
            {relatedItems.length > 0 && (
              <div className="mt-14">
                <h2 className="text-2xl font-bold text-white mb-5">
                  {language === 'fr' ? 'Designs Similaires' : 'Related Designs'}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
                  {relatedItems.map((rel) => (
                    <Link key={rel.id} to={`/design/${rel.id}`}>
                      <div className="glass-card rounded-xl p-3 hover:scale-[1.03] transition-transform cursor-pointer border border-white/10 hover:border-krown-red/30">
                        <div className="aspect-square bg-black/40 rounded-lg flex items-center justify-center mb-3 overflow-hidden p-2">
                          <img
                            src={rel.preview_image}
                            alt={rel.name}
                            loading="lazy"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <p className="text-sm font-bold text-white truncate">{rel.name}</p>
                        <p className="text-xs text-white/40 truncate">{rel.date_added}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-8">
              <Link
                to={categoryLink}
                className="inline-flex items-center gap-2 text-krown-red hover:text-krown-orange transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                {language === 'fr' ? `Retour à ${categoryLabel}` : `Back to ${categoryLabel}`}
              </Link>
            </div>
          </div>
        </div>

        <Footer />
        <WhatsAppShareSheet item={share.item} onClose={share.close} />
        <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
        <LiveItemPaymentModal
          isOpen={paymentModalOpen}
          onClose={() => setPaymentModalOpen(false)}
          item={{ ...summaryItem, price: item.price }}
          onPurchased={() => {
            setPaymentModalOpen(false);
          }}
        />
      </div>
    );
  }

  // Fallback: Static Category Design or Brand Portfolio Logo
  const design = categories.flatMap((c) => c.designs).find((d) => d.id === rawParam);
  const category = categories.find((c) => c.designs.some((d) => d.id === rawParam));
  const cleanLogoId = rawParam.startsWith('logo-') ? rawParam.slice(5) : rawParam;
  const logo = !design ? logos.find((l) => String(l.id) === cleanLogoId) : null;

  if (!design && !logo) {
    return (
      <div className="min-h-screen bg-krown-black flex items-center justify-center">
        <Header />
        <div className="text-center">
          <h1 className="text-2xl font-bold text-white mb-4">Design not found</h1>
          <Link to="/designs/all" className="text-krown-red hover:underline">
            Browse All Designs
          </Link>
        </div>
      </div>
    );
  }

  const item = design || {
    id: `logo-${logo?.id || ''}`,
    title: logo?.name || '',
    titleFr: logo?.name || '',
    image: logo?.image || '',
    downloads: 0,
    rating: 4.5,
    isTrending: false,
    isNew: false,
  };

  const itemCategory = category || {
    slug: 'brands',
    name: 'Brand Logos',
    nameFr: 'Logos de Marque',
  };

  const isPortfolioLogo = !!logo;

  return (
    <div className="min-h-screen bg-gradient-to-b from-krown-black via-krown-dark/50 to-krown-black">
      <Header />
      <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-20 pt-28 sm:pt-32 pb-12">
        <div className="max-w-7xl mx-auto">
          <Breadcrumbs
            className="mb-4"
            items={[
              category
                ? {
                    label: language === 'fr' ? category.nameFr : category.name,
                    to: `/categories/${category.slug}`,
                  }
                : {
                    label: language === 'fr' ? itemCategory.nameFr : itemCategory.name,
                    to: '/designs/all',
                  },
              { label: language === 'fr' ? item.titleFr : item.title },
            ]}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
            <div className="design-image-wrapper light-bg rounded-xl p-8 min-h-[400px] flex items-center justify-center">
              <img
                src={item.image}
                alt={language === 'fr' ? item.titleFr : item.title}
                className="w-full h-auto max-h-[500px] object-contain design-image-shadow"
              />
            </div>

            <div>
              <h1 className="text-3xl sm:text-4xl font-bold text-white mb-2">
                {language === 'fr' ? item.titleFr : item.title}
              </h1>

              {isPortfolioLogo && logo && (
                <p className="text-white/60 text-lg mb-4">{logo.industry}</p>
              )}

              <div className="flex flex-wrap gap-2 mb-4">
                {item.isTrending && (
                  <span className="bg-red-500 px-3 py-1 rounded-full text-sm flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" />
                    {language === 'fr' ? 'Tendance' : 'Trending'}
                  </span>
                )}
                {item.isNew && (
                  <span className="bg-green-500 px-3 py-1 rounded-full text-sm flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    {language === 'fr' ? 'Nouveau' : 'New'}
                  </span>
                )}
              </div>

              {(!isPortfolioLogo || shareCount > 0) && (
                <div className="flex flex-wrap gap-4 text-sm text-white/60 mb-6">
                  {!isPortfolioLogo && (
                    <>
                      <span className="flex items-center gap-1">
                        <Download className="w-4 h-4" />
                        {item.downloads} {language === 'fr' ? 'téléchargements' : 'downloads'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                        {item.rating} / 5.0
                      </span>
                    </>
                  )}
                  {shareCount > 0 && (
                    <span className="flex items-center gap-1 text-[#25D366]/80">
                      <WhatsAppIcon className="w-4 h-4" />
                      {shareCount === 1
                        ? t('share.countOne')
                        : t('share.count').replace('{count}', String(shareCount))}
                    </span>
                  )}
                </div>
              )}

              <div className="bg-white/5 rounded-xl p-4 mb-6 border border-white/10">
                <h3 className="font-bold text-white mb-3">
                  {language === 'fr' ? 'Détails du Design' : 'Design Details'}
                </h3>
                <div className="grid grid-cols-2 gap-3 text-sm text-white/60">
                  <span>{language === 'fr' ? 'Taille du fichier:' : 'File Size:'} 2.4 MB</span>
                  <span>{language === 'fr' ? 'Format:' : 'Format:'} PNG, JPG</span>
                  <span>{language === 'fr' ? 'Dimensions:' : 'Dimensions:'} 1920x1080</span>
                  <span>
                    {language === 'fr' ? 'Licence:' : 'License:'}{' '}
                    {language === 'fr' ? 'Usage personnel' : 'Personal Use'}
                  </span>
                </div>
              </div>

              {shareable &&
                (() => {
                  const shareButton = (
                    <WhatsAppShareButton
                      label={t('share.button')}
                      onClick={() => share.shareDesign(shareable)}
                    />
                  );
                  return design ? (
                    <DownloadButton
                      design={design}
                      onNeedCredits={(reason, product) => openCheckout({ reason, product })}
                      shareAction={shareButton}
                    />
                  ) : (
                    <div className="mb-6">{shareButton}</div>
                  );
                })()}

              <div className="flex flex-wrap gap-2">
                <span className="bg-white/5 px-3 py-1 rounded-full text-sm text-white/60">
                  #{itemCategory.slug}
                </span>
                <span className="bg-white/5 px-3 py-1 rounded-full text-sm text-white/60">
                  #design
                </span>
                <span className="bg-white/5 px-3 py-1 rounded-full text-sm text-white/60">
                  #{language === 'fr' ? 'créatif' : 'creative'}
                </span>
              </div>
            </div>
          </div>

          {category && (
            <div className="mt-12">
              <h2 className="text-2xl font-bold text-white mb-4">
                {language === 'fr' ? 'Designs Similaires' : 'Similar Designs'}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {category.designs
                  .filter((d) => d.id !== item.id)
                  .slice(0, 4)
                  .map((related) => (
                    <Link key={related.id} to={`/design/${related.id}`}>
                      <div className="bg-white/5 rounded-xl p-4 hover:scale-105 transition-transform cursor-pointer border border-white/10 hover:border-krown-red/30">
                        <div className="design-image-wrapper light-bg aspect-square flex items-center justify-center mb-3">
                          <img
                            src={related.image}
                            alt={language === 'fr' ? related.titleFr : related.title}
                            className="w-full h-full object-contain max-h-[120px]"
                          />
                        </div>
                        <p className="text-sm font-bold text-white truncate">
                          {language === 'fr' ? related.titleFr : related.title}
                        </p>
                      </div>
                    </Link>
                  ))}
              </div>
            </div>
          )}

          {logo && (
            <div className="mt-12">
              <h2 className="text-2xl font-bold text-white mb-4">
                {language === 'fr' ? 'Autres Logos' : 'Other Logos'}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {logos
                  .filter((l) => l.id !== logo.id)
                  .slice(0, 4)
                  .map((related) => (
                    <Link key={related.id} to={`/design/logo-${related.id}`}>
                      <div className="bg-white/5 rounded-xl p-4 hover:scale-105 transition-transform cursor-pointer border border-white/10 hover:border-krown-red/30">
                        <div className="bg-white aspect-square flex items-center justify-center mb-3 rounded-xl">
                          <img
                            src={related.image}
                            alt={related.name}
                            className="w-full h-full object-contain max-h-[120px]"
                          />
                        </div>
                        <p className="text-sm font-bold text-white truncate">{related.name}</p>
                        <p className="text-xs text-white/60">{related.industry}</p>
                      </div>
                    </Link>
                  ))}
              </div>
            </div>
          )}

          <div className="mt-8">
            <Link
              to="/#portfolio"
              className="inline-flex items-center gap-2 text-krown-red hover:text-krown-orange transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {language === 'fr' ? 'Retour au Portfolio' : 'Back to Portfolio'}
            </Link>
          </div>
        </div>
      </div>

      <Footer />
      <WhatsAppShareSheet item={share.item} onClose={share.close} />
    </div>
  );
}

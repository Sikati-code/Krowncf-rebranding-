import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Download, Loader2, Sparkles, Coins, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../contexts/UserContext';
import { useLanguage } from '../contexts/LanguageContext';
import { downloadDesign, preloadWatermark } from '../lib/watermark';
import type { Design } from '../data/categories';
import LoginModal from './LoginModal';
import PackStrip from './PackStrip';
import type { CreditPack } from '../data/pricing';

interface DownloadButtonProps {
  design: Design;
  /** Opens the credit-pack picker with a localised reason. */
  onNeedCredits: (reason: string, product?: CreditPack['id']) => void;
  /** Rendered full-width below the download button (the WhatsApp share). */
  shareAction?: ReactNode;
}

export default function DownloadButton({ design, onNeedCredits, shareAction }: DownloadButtonProps) {
  const { user, cleanStatus, recordDownload, spendCreditOnServer } = useUser();
  const { t, language } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const status = cleanStatus(design.id);

  useEffect(() => {
    preloadWatermark();
  }, []);

  const handleDownload = async () => {
    if (busy) return;
    if (status === 'signin') {
      setIsLoginOpen(true);
      return;
    }
    if (status === 'nocredits') {
      toast.info(
        language === 'fr'
          ? '1 crédit (pièce) est nécessaire pour télécharger ce design.'
          : '1 credit (coin) is required to download this design.',
      );
      onNeedCredits(t('packs.reasonClean'), 'single');
      return;
    }
    setBusy(true);
    try {
      // Deduct credit atomically in the MySQL ledger before downloading
      const spend = await spendCreditOnServer(design.id, design.title);
      if (!spend.allowed) {
        if (spend.reason === 'signin_required') {
          setIsLoginOpen(true);
        } else {
          toast.info(
            language === 'fr'
              ? 'Crédits insuffisants sur votre compte. Achetez un pack de crédits pour continuer.'
              : 'Insufficient credits on your account. Get a credit pack to continue.',
          );
          onNeedCredits(t('packs.reasonClean'), 'single');
        }
        return;
      }

      await downloadDesign({
        imageUrl: design.image,
        title: design.title,
        designId: design.id,
        mode: 'clean',
      });
      recordDownload(design.id, design.title, false, spend.credits);
      toast.success(t('download.toastClean'), {
        icon: <Sparkles className="w-4 h-4 text-yellow-400" />,
        description: t('download.creditsLeft').replace('{count}', String(spend.credits)),
      });
    } catch (error) {
      console.warn('Design download failed:', error);
      toast.error(t('download.toastError'));
    } finally {
      setBusy(false);
    }
  };

  const downloadLabel = busy
    ? t('download.processing')
    : status === 'signin'
      ? t('download.signin')
      : status === 'owned'
        ? t('download.again')
        : status === 'credit'
          ? t('download.withCredit')
          : language === 'fr'
            ? 'Acheter 1 Crédit'
            : 'Get 1 Credit';
  const DownloadIcon = busy ? Loader2 : status === 'owned' ? RotateCcw : Download;

  return (
    <div className="mb-6 space-y-3">
      {/* Full-width protected download button — no preview download button */}
      <button
        type="button"
        onClick={handleDownload}
        disabled={busy}
        aria-busy={busy}
        aria-describedby={`download-note-${design.id}`}
        className="w-full min-h-[52px] px-4 py-3.5 bg-gradient-to-r from-krown-red to-krown-orange text-white font-bold rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-transform flex items-center justify-center gap-2 text-sm sm:text-base text-center leading-tight disabled:opacity-70 disabled:cursor-wait disabled:hover:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-krown-black"
      >
        <DownloadIcon className={`w-5 h-5 shrink-0 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
        {downloadLabel}
      </button>

      {/* WhatsApp share for users who want to share without downloading */}
      {shareAction}

      <motion.div
        id={`download-note-${design.id}`}
        key={status}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-center"
      >
        {status === 'owned' || status === 'credit' ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-400/10 border border-yellow-400/30 text-yellow-300 font-medium">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            {status === 'owned'
              ? t('download.ownedNote')
              : t('download.creditNote').replace('{count}', String(user.credits))}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onNeedCredits(t('packs.reasonClean'))}
            className="inline-flex items-center gap-1.5 text-white/50 hover:text-krown-orange transition-colors underline-offset-2 hover:underline"
          >
            <Coins className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
            {status === 'signin'
              ? t('download.signinNote')
              : language === 'fr'
                ? '1 crédit requis pour télécharger le fichier complet'
                : '1 credit required to download the full design file'}
          </button>
        )}
      </motion.div>

      <PackStrip onSelect={(id) => onNeedCredits(t('packs.reasonClean'), id)} />

      <LoginModal isOpen={isLoginOpen} onClose={() => setIsLoginOpen(false)} />
    </div>
  );
}

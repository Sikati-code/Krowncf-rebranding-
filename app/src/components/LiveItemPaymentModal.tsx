import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2, Lock, Globe } from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../contexts/UserContext';
import { useLanguage } from '../contexts/LanguageContext';
import { LIVE_API_BASE, type LiveMediaItem } from '../lib/liveApi';

interface LiveItemPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: LiveMediaItem & { price: string | number };
  onPurchased: () => void;
}

export default function LiveItemPaymentModal({
  isOpen,
  onClose,
  item,
}: LiveItemPaymentModalProps) {
  const { user } = useUser();
  const { language } = useLanguage();
  const [currency, setCurrency] = useState<'XAF' | 'NGN'>(language === 'fr' ? 'XAF' : 'NGN');
  const [convertedXaf, setConvertedXaf] = useState<number>(500);
  const [busy, setBusy] = useState(false);

  const priceNgn = Math.max(1200, Number(item.price || 0) || 1200);

  useEffect(() => {
    // 1 NGN ≈ 0.4 XAF (standard rate, minimum 500 FCFA for single design)
    const xaf = Math.max(500, Math.ceil(priceNgn * 0.4));
    setConvertedXaf(xaf);
  }, [priceNgn]);

  const handleBachs = async () => {
    setBusy(true);
    try {
      const ref = `kcf_bachs_${item.id}_${Date.now()}`;
      const amount = currency === 'XAF' ? convertedXaf : priceNgn;
      const returnUrl = `${window.location.origin}${window.location.pathname}?success=200&item_id=${item.id}&payment_ref=${ref}`;

      const res = await fetch(`${LIVE_API_BASE}/bachsCheckout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'initialize',
          amount,
          currency,
          email: user.email || 'customer@krowncf.com',
          reference: ref,
          product: `live-item:${item.id}`,
          user_id: String(user.liveUserId || user.id || ''),
          item_id: String(item.id),
          return_url: returnUrl,
        }),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.url) {
        window.location.assign(data.url);
        return;
      }
      throw new Error(data?.message || 'Online checkout is temporarily unavailable. Please try again.');
    } catch (err) {
      console.warn('Payment init error:', err);
      toast.error(
        err instanceof Error
          ? err.message
          : 'Unable to initialize payment. Please try again.',
      );
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={busy ? undefined : onClose}
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md bg-gradient-to-b from-krown-dark to-krown-black border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl"
          >
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="absolute top-4 right-4 p-2 text-white/60 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="text-2xl font-bold text-white mb-1">
              {language === 'fr' ? 'Acheter ce Design' : 'Purchase Design'}
            </h2>
            <p className="text-sm text-white/60 mb-5 truncate">{item.name}</p>

            {/* Currency Selector */}
            <div className="mb-4 flex items-center gap-2 p-1 bg-white/5 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setCurrency('XAF')}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                  currency === 'XAF'
                    ? 'bg-krown-orange text-white shadow-md'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                FCFA (XAF) - Mobile Money
              </button>
              <button
                type="button"
                onClick={() => setCurrency('NGN')}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                  currency === 'NGN'
                    ? 'bg-krown-orange text-white shadow-md'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                Naira (NGN) - Card / Transfer
              </button>
            </div>

            <div className="rounded-xl border border-krown-orange/40 bg-krown-orange/10 p-4 mb-5 flex items-center justify-between">
              <div>
                <p className="text-xs text-white/60 uppercase tracking-wider">
                  {language === 'fr' ? 'Prix du fichier complet' : 'Full Source File Price'}
                </p>
                <p className="text-2xl font-bold text-krown-orange">
                  {currency === 'XAF' ? `${convertedXaf.toLocaleString()} FCFA` : `₦${priceNgn.toLocaleString()}`}
                </p>
              </div>
            </div>

            {/* Secure Payment Method Card */}
            <div className="p-3.5 rounded-xl border border-white/15 bg-white/5 mb-5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-krown-orange/20 border border-krown-orange/40 flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5 text-krown-orange" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white">
                    {language === 'fr' ? 'Paiement Sécurisé' : 'Secure Checkout'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                    {language === 'fr' ? 'ACTIF' : 'ACTIVE'}
                  </span>
                </div>
                <span className="block text-xs text-white/60">
                  {currency === 'XAF'
                    ? 'MTN MoMo, Orange Money, Crypto & Card'
                    : 'Bank Transfer, Card & Crypto'}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleBachs}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange font-bold text-white flex items-center justify-center gap-2 hover:scale-[1.02] transition-transform disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{language === 'fr' ? 'Redirection vers le paiement...' : 'Opening checkout...'}</span>
                </>
              ) : (
                <span>
                  {language === 'fr' ? 'Payer' : 'Pay'}{' '}
                  {currency === 'XAF' ? `${convertedXaf.toLocaleString()} FCFA` : `₦${priceNgn.toLocaleString()}`}
                </span>
              )}
            </button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-white/40">
              <Lock className="w-3 h-3" />
              {language === 'fr' ? 'Paiement 100% sécurisé' : '100% Secure Encrypted Checkout'}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

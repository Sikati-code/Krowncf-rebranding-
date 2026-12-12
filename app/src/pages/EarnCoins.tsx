import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Coins,
  Share2,
  Mic,
  Music,
  Heart,
  MessageCircle,
  CheckCircle2,
  Copy,
  Play,
  Square,
  Gift,
  Sparkles,
  ExternalLink,
  ShoppingBag,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import Header from '../components/Header';
import Footer from '../components/Footer';
import LoginModal from '../components/LoginModal';
import WhatsAppIcon from '../components/icons/WhatsAppIcon';
import { useUser } from '../contexts/UserContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useCheckout } from '../contexts/CheckoutContext';
import {
  buildReferralUrl,
  claimActivityReward,
  fetchRewardsStatus,
  isRewardClaimed,
  PODCAST_EPISODES,
  recordPodcastEngagement,
  recordShareProgress,
  recordVerifiedListen,
  REWARD_SONGS,
  type RewardId,
  type RewardsStatus,
} from '../lib/rewardsApi';

const LISTEN_REQUIRED_SECONDS = 25;

export default function EarnCoins() {
  const { user, addCredits } = useUser();
  const { language, t } = useLanguage();
  const { openCheckout } = useCheckout();
  const [loginOpen, setLoginOpen] = useState(false);

  const uid = user.liveUserId || (user.signedIn && user.id !== 'guest' ? user.id : '');

  const [status, setStatus] = useState<RewardsStatus>({
    referrals_count: 0,
    podcast_listens: [],
    podcast_engagement: {},
    completed_podcasts_count: 0,
    song_listens: [],
    packs_bought: 0,
    claimed: [],
  });
  const [claimingId, setClaimingId] = useState<RewardId | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Active verified listen player (Podcast or Song)
  const [activeMedia, setActiveMedia] = useState<{
    type: 'podcast' | 'song';
    id: string;
    title: string;
    youtubeId: string;
  } | null>(null);
  const [listenSeconds, setListenSeconds] = useState(0);
  const completedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    void fetchRewardsStatus(uid).then(setStatus);
  }, [uid]);

  // Live verified listening timer while embedded player is open
  useEffect(() => {
    if (!activeMedia) {
      setListenSeconds(0);
      completedRef.current = null;
      return;
    }
    setListenSeconds(0);
    completedRef.current = null;
    const timer = window.setInterval(() => {
      setListenSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeMedia]);

  useEffect(() => {
    if (!activeMedia || !uid) return;
    const key = `${activeMedia.type}:${activeMedia.id}`;
    if (listenSeconds >= LISTEN_REQUIRED_SECONDS && completedRef.current !== key) {
      completedRef.current = key;
      void recordVerifiedListen(uid, activeMedia.type, activeMedia.id).then((next) => {
        setStatus(next);
        toast.success(
          activeMedia.type === 'song'
            ? language === 'fr'
              ? 'Écoute vérifiée ! Cliquez sur "Réclamer +2 Pièces" ci-dessous.'
              : 'Song listen verified! Click "Claim +2 Coins" below.'
            : language === 'fr'
              ? 'Écoute du podcast vérifiée ! Cliquez sur "Réclamer +1 Pièce".'
              : 'Podcast listen verified! Click "Claim +1 Coin" below.',
        );
      });
    }
  }, [listenSeconds, activeMedia, uid, language]);

  const requireAuth = () => {
    if (!user.signedIn || !uid) {
      toast.info(
        language === 'fr'
          ? 'Connectez-vous ou créez un compte gratuit pour gagner et cumuler des pièces !'
          : 'Sign in or create a free account to track and claim your free coins!',
      );
      setLoginOpen(true);
      return false;
    }
    return true;
  };

  const referralUrl = uid ? buildReferralUrl(uid) : 'https://krowncf.com/';

  const handleSocialShare = async (channel: 'whatsapp' | 'facebook' | 'twitter' | 'telegram' | 'copy') => {
    if (!requireAuth()) return;
    const msg =
      language === 'fr'
        ? `Découvre Krown Creative Factory : édite des flyers pros en ligne gratuitement et télécharge tes designs ! ${referralUrl}`
        : `Check out Krown Creative Factory — edit pro flyers directly online and download stunning graphics! ${referralUrl}`;

    if (channel === 'whatsapp') {
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    } else if (channel === 'facebook') {
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralUrl)}`,
        '_blank',
        'noopener,noreferrer',
      );
    } else if (channel === 'twitter') {
      window.open(
        `https://twitter.com/intent/tweet?text=${encodeURIComponent(msg)}`,
        '_blank',
        'noopener,noreferrer',
      );
    } else if (channel === 'telegram') {
      window.open(
        `https://t.me/share/url?url=${encodeURIComponent(referralUrl)}&text=${encodeURIComponent(msg)}`,
        '_blank',
        'noopener,noreferrer',
      );
    } else {
      try {
        await navigator.clipboard.writeText(referralUrl);
        toast.success(language === 'fr' ? 'Lien de parrainage copié !' : 'Referral link copied!');
      } catch {
        toast.info(referralUrl);
      }
    }

    const next = await recordShareProgress(uid, channel, 1);
    setStatus(next);
    if (channel !== 'copy') {
      toast.success(
        language === 'fr'
          ? `Partage enregistré (${next.referrals_count} personne(s)) ! Cliquez sur Réclamer pour recevoir +1 pièce par personne.`
          : `Share recorded (${next.referrals_count} person${next.referrals_count === 1 ? '' : 's'} reached)! Claim +1 coin per person right below.`,
      );
    }
  };

  const handlePodcastAction = async (
    epId: string,
    epTitle: string,
    kind: 'like' | 'share' | 'comment',
  ) => {
    if (!requireAuth()) return;
    if (kind === 'share') {
      const shareText = `Listen to "${epTitle}" on Krown Creative Factory Podcast! ${referralUrl}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
    }
    const commentText = kind === 'comment' ? (commentDrafts[epId] || '').trim() : '';
    if (kind === 'comment' && !commentText) {
      toast.error(language === 'fr' ? 'Écrivez un court commentaire d’abord.' : 'Please type a short comment first.');
      return;
    }
    const next = await recordPodcastEngagement(uid, epId, kind, commentText);
    setStatus(next);
    if (kind === 'comment') {
      setCommentDrafts((d) => ({ ...d, [epId]: '' }));
    }
    toast.success(
      kind === 'like'
        ? 'Podcast liked!'
        : kind === 'share'
          ? 'Podcast shared!'
          : 'Comment posted!',
    );
  };

  const handleClaim = async (rewardId: RewardId) => {
    if (!requireAuth() || claimingId) return;
    setClaimingId(rewardId);
    try {
      const res = await claimActivityReward(uid, rewardId);
      setStatus(res.status);
      if (res.ok && res.coins > 0) {
        const uniqueRef =
          rewardId === 'share_per_person'
            ? `reward_share_person_${res.status.share_coins_claimed || Date.now()}_${uid}`
            : `reward_${rewardId}_${uid}`;
        addCredits(
          uniqueRef,
          `reward_${rewardId}`,
          res.coins,
          res.status.credits,
        );
        toast.success(res.message, {
          icon: <Coins className="w-4 h-4 text-yellow-400" />,
        });
      } else {
        toast.info(res.message);
      }
    } finally {
      setClaimingId(null);
    }
  };

  const unclaimedShareCoins = Math.max(
    0,
    typeof status.unclaimed_share_coins === 'number'
      ? status.unclaimed_share_coins
      : status.referrals_count - (status.share_coins_claimed || 0),
  );

  const shareTiers: { id: RewardId; target: number; coins: number; label: string }[] = [
    { id: 'share_20', target: 20, coins: 5, label: language === 'fr' ? 'Bonus 20 personnes' : '20 People Bonus' },
    { id: 'share_50', target: 50, coins: 10, label: language === 'fr' ? 'Bonus 50 personnes' : '50 People Bonus' },
    { id: 'share_100', target: 100, coins: 25, label: language === 'fr' ? 'Bonus 100 personnes' : '100 People Bonus' },
  ];

  const podcastListenClaimed = uid ? isRewardClaimed(status, 'podcast_listen', uid) : false;
  const podcastEngageClaimed = uid ? isRewardClaimed(status, 'podcast_engage_5', uid) : false;
  const songListenClaimed = uid ? isRewardClaimed(status, 'song_listen', uid) : false;
  const packsBonusClaimed = uid ? isRewardClaimed(status, 'packs_10_bonus', uid) : false;

  return (
    <div
      className="min-h-screen bg-custom text-white overflow-x-hidden"
      style={{ backgroundImage: 'url(/assets/background.png)' }}
    >
      <Header />
      <main className="pt-28 sm:pt-32 pb-24 px-4 sm:px-6 lg:px-12 xl:px-20">
        <div className="max-w-5xl mx-auto space-y-8">
          {/* HERO BANNER */}
          <div className="glass-card rounded-3xl p-6 sm:p-8 border border-krown-orange/30 bg-gradient-to-br from-krown-red/15 via-krown-dark/90 to-krown-black">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-yellow-400/15 border border-yellow-400/35 text-yellow-300 text-xs font-bold mb-3">
                  <Gift className="w-3.5 h-3.5" />
                  {language === 'fr' ? 'GAGNEZ DES PIÈCES GRATUITES' : 'EARN FREE COINS & CREDITS'}
                </div>
                <h1 className="text-3xl sm:text-4xl font-black text-white mb-2">
                  {language === 'fr'
                    ? 'Faites des Activités, Gagnez des Pièces'
                    : 'Complete Activities, Earn Free Coins'}
                </h1>
                <p className="text-sm sm:text-base text-white/65 max-w-2xl">
                  {language === 'fr'
                    ? 'Recevez 5 pièces offertes à la création du compte, gagnez +1 pièce par personne avec qui vous partagez, écoutez nos podcasts & chansons, et débloquez vos flyers sans filigrane !'
                    : 'Get 5 FREE welcome coins when you create an account, earn +1 coin for every 1 person you share with, listen to KrownCF podcasts & songs, and unlock watermark-free flyers!'}
                </p>
              </div>

              <div className="shrink-0 rounded-2xl bg-black/50 border border-white/10 p-5 text-center min-w-[200px]">
                <span className="text-xs text-white/50 block mb-1">
                  {language === 'fr' ? 'Votre Solde Actuel' : 'Your Coin Balance'}
                </span>
                <div className="text-4xl font-black text-krown-orange flex items-center justify-center gap-2">
                  <Coins className="w-8 h-8 text-yellow-400" />
                  {user.signedIn ? user.credits : 0}
                </div>
                {!user.signedIn ? (
                  <button
                    type="button"
                    onClick={() => setLoginOpen(true)}
                    className="mt-3 w-full py-2 px-4 rounded-xl bg-krown-red hover:bg-krown-orange text-xs font-bold text-white transition-colors"
                  >
                    Sign In (+5 Free Welcome Coins!)
                  </button>
                ) : (
                  <Link
                    to="/studio"
                    className="mt-3 inline-block text-xs font-semibold text-krown-orange hover:underline"
                  >
                    Use Coins in Design Studio →
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* LIVE EMBEDDED PLAYER MODAL/BAR WHEN LISTENING TO A PODCAST OR SONG */}
          {activeMedia && (
            <div className="glass-card rounded-2xl p-5 border-2 border-krown-orange bg-[#14141b] shadow-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-krown-orange/20 flex items-center justify-center shrink-0">
                    {activeMedia.type === 'song' ? (
                      <Music className="w-5 h-5 text-krown-orange" />
                    ) : (
                      <Mic className="w-5 h-5 text-krown-orange" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] uppercase tracking-wider text-krown-orange font-bold block">
                      {activeMedia.type === 'song'
                        ? 'Verified Song Listen (+2 Coins)'
                        : 'Verified Podcast Listen (+1 Coin)'}
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-white truncate">
                      {activeMedia.title}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveMedia(null)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Square className="w-3 h-3" /> Close Player
                </button>
              </div>

              <div className="aspect-video w-full max-h-[340px] rounded-xl overflow-hidden bg-black border border-white/10">
                <iframe
                  title={activeMedia.title}
                  src={`https://www.youtube.com/embed/${activeMedia.youtubeId}?autoplay=1&rel=0`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/75 font-medium">
                    {listenSeconds >= LISTEN_REQUIRED_SECONDS
                      ? 'Listening verified! You can claim your coin reward now.'
                      : `Listening progress: ${listenSeconds}s / ${LISTEN_REQUIRED_SECONDS}s`}
                  </span>
                  <span className="font-bold text-krown-orange">
                    {Math.min(100, Math.round((listenSeconds / LISTEN_REQUIRED_SECONDS) * 100))}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-krown-red to-krown-orange transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.round((listenSeconds / LISTEN_REQUIRED_SECONDS) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 1. SHARE ON WHATSAPP & SOCIAL MEDIA (20 -> +1, 50 -> +3, 100 -> +10) */}
          <section id="share" className="glass-card rounded-2xl p-6 border border-white/10 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#25D366]/20 border border-[#25D366]/40 flex items-center justify-center shrink-0">
                  <Share2 className="w-5 h-5 text-[#25D366]" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    {language === 'fr'
                      ? 'Partagez à 1 Personne = +1 Pièce Gratuite !'
                      : 'Share to 1 Person → Get +1 Free Coin!'}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/65">
                    {language === 'fr'
                      ? 'Chaque personne avec qui vous partagez sur WhatsApp ou les réseaux sociaux vous rapporte +1 pièce immédiate — plus des gros bonus à 20 (+5), 50 (+10) et 100 (+25) !'
                      : 'Every single person you share with on WhatsApp or social media earns you +1 Coin right away — plus extra bonus drops at 20 (+5), 50 (+10) & 100 (+25) people!'}
                  </p>
                </div>
              </div>
              <div className="px-3.5 py-1.5 rounded-full bg-[#25D366]/15 border border-[#25D366]/35 text-[#25D366] text-xs font-bold">
                {status.referrals_count} {status.referrals_count === 1 ? 'Person' : 'People'} Shared
              </div>
            </div>

            {/* Instant 1-for-1 Share Claim Banner */}
            <div className="rounded-2xl p-4 border border-[#25D366]/40 bg-[#25D366]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  <Coins className="w-4 h-4 text-yellow-300" />
                  {language === 'fr'
                    ? '1 personne partagée = +1 pièce instantanée'
                    : '1 Person Shared = +1 Coin Immediately'}
                </p>
                <p className="text-xs text-white/70 mt-0.5">
                  {unclaimedShareCoins > 0
                    ? language === 'fr'
                      ? `Vous avez +${unclaimedShareCoins} pièce(s) prête(s) à réclamer maintenant !`
                      : `You have +${unclaimedShareCoins} unclaimed share coin${unclaimedShareCoins === 1 ? '' : 's'} ready to claim now!`
                    : language === 'fr'
                      ? 'Partagez votre lien avec 1 ami ci-dessous pour débloquer votre prochaine pièce !'
                      : 'Share your personal link with 1 friend below to unlock your next free coin!'}
                </p>
              </div>
              <button
                type="button"
                disabled={unclaimedShareCoins <= 0 || claimingId === 'share_per_person'}
                onClick={() => void handleClaim('share_per_person')}
                className={`px-4 py-2.5 rounded-xl text-xs font-extrabold shrink-0 transition-all flex items-center justify-center gap-1.5 ${
                  unclaimedShareCoins > 0
                    ? 'bg-gradient-to-r from-[#25D366] to-emerald-400 text-black shadow-lg hover:scale-[1.02]'
                    : 'bg-white/10 text-white/45 cursor-not-allowed'
                }`}
              >
                <Coins className="w-4 h-4" />
                {unclaimedShareCoins > 0
                  ? `Claim +${unclaimedShareCoins} ${unclaimedShareCoins === 1 ? 'Coin' : 'Coins'}`
                  : 'Share to 1 Person (+1 Coin)'}
              </button>
            </div>

            {/* Personal Referral Link + Social Share Buttons */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={referralUrl}
                className="flex-1 h-11 px-3.5 rounded-xl bg-black/50 border border-white/15 text-xs sm:text-sm font-mono text-white/85 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleSocialShare('copy')}
                className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
              >
                <Copy className="w-4 h-4" /> Copy Link
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleSocialShare('whatsapp')}
                className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-black font-bold text-xs flex items-center gap-2 transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4" /> Share on WhatsApp
              </button>
              <button
                type="button"
                onClick={() => void handleSocialShare('facebook')}
                className="px-4 py-2.5 rounded-xl bg-[#1877F2]/25 hover:bg-[#1877F2]/40 border border-[#1877F2]/50 text-white font-semibold text-xs"
              >
                Share on Facebook
              </button>
              <button
                type="button"
                onClick={() => void handleSocialShare('twitter')}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold text-xs"
              >
                Share on X / Twitter
              </button>
              <button
                type="button"
                onClick={() => void handleSocialShare('telegram')}
                className="px-4 py-2.5 rounded-xl bg-[#229ED9]/25 hover:bg-[#229ED9]/40 border border-[#229ED9]/50 text-white font-semibold text-xs"
              >
                Share on Telegram
              </button>
            </div>

            {/* 3 Share Milestones */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {shareTiers.map((tier) => {
                const claimed = uid ? isRewardClaimed(status, tier.id, uid) : false;
                const ready = status.referrals_count >= tier.target && !claimed;
                const pct = Math.min(100, Math.round((status.referrals_count / tier.target) * 100));
                return (
                  <div
                    key={tier.id}
                    className={`rounded-2xl p-4 border transition-colors ${
                      claimed
                        ? 'bg-emerald-500/10 border-emerald-500/35'
                        : ready
                          ? 'bg-krown-orange/15 border-krown-orange'
                          : 'bg-white/5 border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-white">{tier.label}</span>
                      <span className="px-2 py-0.5 rounded-full bg-yellow-400/20 text-yellow-300 text-[11px] font-black">
                        +{tier.coins} {tier.coins === 1 ? 'Coin' : 'Coins'}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden my-2.5">
                      <div
                        className="h-full bg-gradient-to-r from-[#25D366] to-krown-orange transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-white/50 mb-3">
                      <span>
                        {Math.min(status.referrals_count, tier.target)} / {tier.target}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <button
                      type="button"
                      disabled={!ready || claimingId === tier.id}
                      onClick={() => void handleClaim(tier.id)}
                      className={`w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                        claimed
                          ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                          : ready
                            ? 'bg-gradient-to-r from-krown-red to-krown-orange text-white shadow-glow'
                            : 'bg-white/5 text-white/40 cursor-not-allowed'
                      }`}
                    >
                      {claimed ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Claimed
                        </>
                      ) : ready ? (
                        <>
                          <Coins className="w-3.5 h-3.5" /> Claim +{tier.coins} Coins
                        </>
                      ) : (
                        `Share ${Math.max(0, tier.target - status.referrals_count)} more`
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2. LISTEN TO PODCAST (+1 COIN) & LIKE, SHARE & COMMENT ON 5 PODCASTS (+1 COIN) */}
          <section id="podcasts" className="glass-card rounded-2xl p-6 border border-white/10 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-krown-orange/20 border border-krown-orange/40 flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5 text-krown-orange" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    {language === 'fr'
                      ? 'Podcasts KrownCF : Écoutez (+1) & Aimez/Partagez/Commentez 5 (+1)'
                      : 'KrownCF Podcasts: Listen (+1 Coin) & Engage 5 Episodes (+1 Coin)'}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/60">
                    Listen to any episode of <strong>Kreativity = Intelligence + Fun</strong> to earn <strong>+1 coin</strong>, and Like, Share & Comment on all <strong>5 episodes</strong> for another <strong>+1 coin</strong>!
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={podcastListenClaimed || status.podcast_listens.length < 1 || claimingId === 'podcast_listen'}
                  onClick={() => void handleClaim('podcast_listen')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                    podcastListenClaimed
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : status.podcast_listens.length >= 1
                        ? 'bg-gradient-to-r from-krown-red to-krown-orange text-white shadow-glow'
                        : 'bg-white/5 border border-white/10 text-white/45 cursor-not-allowed'
                  }`}
                >
                  {podcastListenClaimed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Coins className="w-3.5 h-3.5" />}
                  {podcastListenClaimed ? 'Listen Claimed (+1)' : 'Claim Listen (+1 Coin)'}
                </button>
                <button
                  type="button"
                  disabled={podcastEngageClaimed || status.completed_podcasts_count < 5 || claimingId === 'podcast_engage_5'}
                  onClick={() => void handleClaim('podcast_engage_5')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                    podcastEngageClaimed
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : status.completed_podcasts_count >= 5
                        ? 'bg-gradient-to-r from-krown-red to-krown-orange text-white shadow-glow'
                        : 'bg-white/5 border border-white/10 text-white/45 cursor-not-allowed'
                  }`}
                >
                  {podcastEngageClaimed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Coins className="w-3.5 h-3.5" />}
                  {podcastEngageClaimed
                    ? '5-Podcast Claimed (+1)'
                    : `5 Podcasts (${status.completed_podcasts_count}/5) +1 Coin`}
                </button>
              </div>
            </div>

            {/* 5 Interactive Podcast Episode Cards */}
            <div className="space-y-3">
              {PODCAST_EPISODES.map((ep) => {
                const eng = status.podcast_engagement[ep.id] || { liked: false, shared: false, comment: '' };
                const epDone = eng.liked && eng.shared && eng.comment.trim().length > 0;
                const listened = status.podcast_listens.includes(ep.id);
                return (
                  <div
                    key={ep.id}
                    className={`rounded-2xl p-4 border transition-colors ${
                      epDone
                        ? 'bg-emerald-500/10 border-emerald-500/35'
                        : 'bg-white/5 border-white/10'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2 py-0.5 rounded bg-krown-orange/20 text-krown-orange text-[10px] font-bold">
                            EP {ep.number}
                          </span>
                          <span className="text-[11px] text-white/45">{ep.duration}</span>
                          {listened && (
                            <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" /> Listened
                            </span>
                          )}
                          {epDone && (
                            <span className="text-[10px] text-emerald-300 font-bold">
                              ✓ Liked, Shared & Commented
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-white">
                          {language === 'fr' ? ep.titleFr : ep.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (!requireAuth()) return;
                            setActiveMedia({
                              type: 'podcast',
                              id: ep.id,
                              title: language === 'fr' ? ep.titleFr : ep.title,
                              youtubeId: ep.youtubeId || '60gZ6lqZOE0',
                            });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-krown-orange hover:bg-krown-red text-white text-xs font-bold flex items-center gap-1"
                        >
                          <Play className="w-3 h-3" /> Listen (+1)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePodcastAction(ep.id, ep.title, 'like')}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${
                            eng.liked
                              ? 'bg-pink-500/20 border-pink-400 text-pink-300'
                              : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${eng.liked ? 'fill-current' : ''}`} />
                          {eng.liked ? 'Liked' : 'Like'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePodcastAction(ep.id, ep.title, 'share')}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${
                            eng.shared
                              ? 'bg-[#25D366]/20 border-[#25D366] text-[#25D366]'
                              : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'
                          }`}
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          {eng.shared ? 'Shared' : 'Share'}
                        </button>
                        <a
                          href={ep.spotifyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/55 hover:text-[#1DB954]"
                          title="Open on Spotify"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>

                    {/* Comment input */}
                    <div className="mt-3 flex gap-2">
                      <input
                        type="text"
                        value={commentDrafts[ep.id] ?? ''}
                        onChange={(e) => setCommentDrafts((d) => ({ ...d, [ep.id]: e.target.value }))}
                        placeholder={
                          eng.comment
                            ? `Your comment: "${eng.comment}"`
                            : language === 'fr'
                              ? 'Ajoutez un commentaire sur cet épisode...'
                              : 'Write a quick comment about this episode...'
                        }
                        className="flex-1 h-9 px-3 rounded-lg bg-black/40 border border-white/10 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-krown-orange"
                      />
                      <button
                        type="button"
                        onClick={() => void handlePodcastAction(ep.id, ep.title, 'comment')}
                        className="px-3 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1 shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        <MessageCircle className="w-3 h-3 sm:hidden" />
                        <span className="hidden sm:inline">{eng.comment ? 'Update' : 'Comment'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. LISTEN TO 1 SONG -> EARN +2 COINS */}
          <section id="music" className="glass-card rounded-2xl p-6 border border-white/10 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-purple-500/20 border border-purple-400/40 flex items-center justify-center shrink-0">
                  <Music className="w-5 h-5 text-purple-300" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    {language === 'fr'
                      ? 'Écoutez 1 Chanson & Gagnez +2 Pièces'
                      : 'Listen to 1 Song & Earn +2 Coins'}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/60">
                    Play any official KrownCF song for {LISTEN_REQUIRED_SECONDS} seconds right here to unlock <strong>+2 free coins</strong>!
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={songListenClaimed || status.song_listens.length < 1 || claimingId === 'song_listen'}
                onClick={() => void handleClaim('song_listen')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                  songListenClaimed
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : status.song_listens.length >= 1
                      ? 'bg-gradient-to-r from-purple-600 to-krown-orange text-white shadow-glow'
                      : 'bg-white/5 border border-white/10 text-white/45 cursor-not-allowed'
                }`}
              >
                {songListenClaimed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Coins className="w-3.5 h-3.5" />}
                {songListenClaimed ? 'Song Reward Claimed (+2)' : 'Claim +2 Coins'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {REWARD_SONGS.map((song) => {
                const listened = status.song_listens.includes(song.id);
                return (
                  <div
                    key={song.id}
                    className={`rounded-2xl p-4 border bg-gradient-to-br ${song.gradient} border-white/15 flex flex-col justify-between gap-3`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <Music className="w-6 h-6 text-white/85" />
                        {listened ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-200 text-[10px] font-bold">
                            ✓ Verified
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-yellow-400/25 text-yellow-200 text-[10px] font-bold">
                            +2 Coins
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-white leading-snug">{song.title}</h3>
                      <p className="text-xs text-white/65">{song.artist}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!requireAuth()) return;
                          setActiveMedia({
                            type: 'song',
                            id: song.id,
                            title: `${song.title} — ${song.artist}`,
                            youtubeId: song.youtubeId,
                          });
                        }}
                        className="flex-1 py-2 px-3 rounded-xl bg-black/50 hover:bg-black/75 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" /> Play Song
                      </button>
                      <a
                        href={song.streamingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-xl bg-black/40 hover:bg-black/65 text-white/75"
                        title="Stream Link"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. BUY 10-CREDIT PACK -> GET +2 FREE BONUS COINS (12 TOTAL!) + 10 PACKS LOYALTY */}
          <section id="pack-bonus" className="glass-card rounded-2xl p-6 border border-yellow-400/30 bg-gradient-to-r from-yellow-400/10 via-krown-orange/10 to-transparent">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-yellow-400/20 border border-yellow-400/40 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5 text-yellow-300" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-yellow-400/20 text-yellow-300 text-[10px] font-black mb-1.5">
                    <Sparkles className="w-3 h-3" /> +5 FREE BONUS COINS
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    {language === 'fr'
                      ? 'Super Pack : 35 Pièces (30 + 5 Pièces Offertes !)'
                      : 'Super Value Pack: Get 35 Coins (30 + 5 Free Bonus Coins!)'}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/65 max-w-xl">
                    Every <strong>Super Pack</strong> automatically credits <strong>35 coins (30 + 5 FREE)</strong> to your account immediately — plus buying 10 packs total unlocks an extra <strong>+5 Loyalty Coins</strong> ({status.packs_bought}/10 packs).
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openCheckout({ reason: t('packs.reasonClean'), product: 'pack10' })}
                  className="px-5 py-3 rounded-xl bg-gradient-to-r from-krown-red to-krown-orange text-white font-bold text-xs sm:text-sm shadow-glow hover:scale-[1.02] transition-transform flex items-center justify-center gap-2"
                >
                  <Coins className="w-4 h-4 text-yellow-300" />
                  Get Super Pack (35 Coins)
                </button>
                {status.packs_bought >= 10 && !packsBonusClaimed && (
                  <button
                    type="button"
                    onClick={() => void handleClaim('packs_10_bonus')}
                    className="px-4 py-3 rounded-xl bg-emerald-500 text-black font-bold text-xs"
                  >
                    Claim +5 Loyalty Coins
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>
      <Footer />
      <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
}

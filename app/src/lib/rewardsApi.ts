/**
 * KrownCF Earn Coins / Rewards API Client + Local Dev Fallback
 *
 * Supports all 5 website coin-earning activities:
 * 1. Share to 20 / 50 / 100 people on WhatsApp or Social Media (+1 / +3 / +10 coins)
 * 2. Listen to a Podcast (+1 coin)
 * 3. Like, Share & Comment on 5 Podcasts (+1 coin)
 * 4. Buy Pack of 10 (+2 free bonus coins built-in) + 10-Pack Loyalty Bonus (+2 coins)
 * 5. Listen to 1 Song (+2 coins)
 */

const LIVE_API_BASE = 'https://krowncf.com/admin/web_api';

export type RewardId =
  | 'share_per_person'
  | 'share_1'
  | 'share_20'
  | 'share_50'
  | 'share_100'
  | 'podcast_listen'
  | 'podcast_engage_5'
  | 'song_listen'
  | 'packs_10_bonus';

export interface PodcastEpisodeItem {
  id: string;
  number: number;
  title: string;
  titleFr: string;
  duration: string;
  spotifyUrl: string;
  youtubeUrl: string;
  youtubeId?: string;
}

export interface RewardSongItem {
  id: string;
  title: string;
  artist: string;
  gradient: string;
  youtubeId: string;
  streamingUrl: string;
}

export const PODCAST_EPISODES: PodcastEpisodeItem[] = [
  {
    id: 'ep-1',
    number: 1,
    title: 'Building a Creative Brand From Scratch in Africa',
    titleFr: 'Créer une Marque Créative de Zéro en Afrique',
    duration: '28 min',
    spotifyUrl: 'https://open.spotify.com/show/5UBM3i3aFxAz4zYR1SW8Ef',
    youtubeUrl: 'https://youtu.be/60gZ6lqZOE0',
    youtubeId: '60gZ6lqZOE0',
  },
  {
    id: 'ep-2',
    number: 2,
    title: 'Kreativity = Intelligence + Fun: Finding Your Design Voice',
    titleFr: 'Kreativity = Intelligence + Fun : Trouver Votre Style',
    duration: '34 min',
    spotifyUrl: 'https://open.spotify.com/show/5UBM3i3aFxAz4zYR1SW8Ef',
    youtubeUrl: 'https://youtu.be/zhKM4NL9Wi4',
    youtubeId: 'zhKM4NL9Wi4',
  },
  {
    id: 'ep-3',
    number: 3,
    title: 'Pricing Creative Work & Turning Followers Into Clients',
    titleFr: 'Fixer Ses Tarifs Créatifs & Convertir Ses Abonnés',
    duration: '31 min',
    spotifyUrl: 'https://open.spotify.com/show/5UBM3i3aFxAz4zYR1SW8Ef',
    youtubeUrl: 'https://youtu.be/z4yG33Rc6yo',
    youtubeId: 'z4yG33Rc6yo',
  },
  {
    id: 'ep-4',
    number: 4,
    title: 'Flyer & Event Graphics Secrets That Sell Out Shows',
    titleFr: 'Secrets des Flyers Événementiels qui Remplissent les Salles',
    duration: '26 min',
    spotifyUrl: 'https://open.spotify.com/show/5UBM3i3aFxAz4zYR1SW8Ef',
    youtubeUrl: 'https://youtube.com/playlist?list=PLINg5DBWIOlk&si=c6fr_JtEtpIWj7eI',
    youtubeId: '60gZ6lqZOE0',
  },
  {
    id: 'ep-5',
    number: 5,
    title: 'Collaboration, Music & Visual Storytelling at Krown CF',
    titleFr: 'Collaboration, Musique & Storytelling Visuel chez Krown CF',
    duration: '39 min',
    spotifyUrl: 'https://open.spotify.com/show/5UBM3i3aFxAz4zYR1SW8Ef',
    youtubeUrl: 'https://youtube.com/playlist?list=PLINg5DBWIOlk&si=c6fr_JtEtpIWj7eI',
    youtubeId: 'zhKM4NL9Wi4',
  },
];

export const REWARD_SONGS: RewardSongItem[] = [
  {
    id: 'song-1',
    title: 'Kinym',
    artist: 'Krown CF',
    gradient: 'from-purple-600/40 to-blue-600/40',
    youtubeId: '60gZ6lqZOE0',
    streamingUrl: 'https://distrokid.com/hyperfollow/krowncf/kinym',
  },
  {
    id: 'song-2',
    title: 'Tripping (feat. Swinem & Boy Koli)',
    artist: 'Krown CF',
    gradient: 'from-krown-red/40 to-red-600/40',
    youtubeId: 'zhKM4NL9Wi4',
    streamingUrl: 'https://distrokid.com/hyperfollow/krowncf/tripping-feat-swinem--boy-koli',
  },
  {
    id: 'song-3',
    title: 'Not Your Mate',
    artist: 'Reno Snr',
    gradient: 'from-emerald-600/40 to-teal-600/40',
    youtubeId: 'z4yG33Rc6yo',
    streamingUrl: 'https://ditto.fm/not-your-mate-reno-snr',
  },
  {
    id: 'song-4',
    title: 'Creative Vibes',
    artist: 'KCF All Stars',
    gradient: 'from-pink-600/40 to-rose-600/40',
    youtubeId: '60gZ6lqZOE0',
    streamingUrl: 'https://youtube.com/@KrownCreativeFactory',
  },
];

export interface PodcastEngagementState {
  liked: boolean;
  shared: boolean;
  comment: string;
}

export interface RewardsStatus {
  referrals_count: number;
  share_coins_claimed?: number;
  unclaimed_share_coins?: number;
  podcast_listens: string[];
  podcast_engagement: Record<string, PodcastEngagementState>;
  completed_podcasts_count: number;
  song_listens: string[];
  packs_bought: number;
  claimed: string[];
  credits?: number;
  claim_result?: {
    credited: boolean;
    already_claimed?: boolean;
    coins?: number;
    credits?: number;
  } | null;
}

const DEFAULT_STATUS: RewardsStatus = {
  referrals_count: 0,
  share_coins_claimed: 0,
  unclaimed_share_coins: 0,
  podcast_listens: [],
  podcast_engagement: {},
  completed_podcasts_count: 0,
  song_listens: [],
  packs_bought: 0,
  claimed: [],
};

const REWARD_COIN_AMOUNTS: Record<RewardId, number> = {
  share_per_person: 1,
  share_1: 1,
  share_20: 5,
  share_50: 10,
  share_100: 25,
  podcast_listen: 1,
  podcast_engage_5: 1,
  song_listen: 2,
  packs_10_bonus: 5,
};

function localKey(userId: string) {
  return `kcf_rewards_v1_${userId}`;
}

function loadLocalStatus(userId: string): RewardsStatus {
  try {
    const raw = localStorage.getItem(localKey(userId));
    if (!raw) return { ...DEFAULT_STATUS, podcast_engagement: {} };
    const parsed = JSON.parse(raw) as Partial<RewardsStatus>;
    return {
      ...DEFAULT_STATUS,
      ...parsed,
      podcast_engagement: parsed.podcast_engagement || {},
      podcast_listens: Array.isArray(parsed.podcast_listens) ? parsed.podcast_listens : [],
      song_listens: Array.isArray(parsed.song_listens) ? parsed.song_listens : [],
      claimed: Array.isArray(parsed.claimed) ? parsed.claimed : [],
    };
  } catch {
    return { ...DEFAULT_STATUS, podcast_engagement: {} };
  }
}

function saveLocalStatus(userId: string, state: RewardsStatus) {
  try {
    localStorage.setItem(localKey(userId), JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function countCompletedPodcasts(eng: Record<string, PodcastEngagementState>): number {
  return Object.values(eng).filter((e) => e.liked && e.shared && e.comment.trim().length > 0).length;
}

async function postRewardsApi(payload: Record<string, unknown>): Promise<RewardsStatus | null> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/rewards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (data?.status === 'success') {
      const refCount = Number(data.referrals_count || 0);
      const claimedShare = Number(data.share_coins_claimed || 0);
      return {
        referrals_count: refCount,
        share_coins_claimed: claimedShare,
        unclaimed_share_coins:
          typeof data.unclaimed_share_coins === 'number'
            ? Number(data.unclaimed_share_coins)
            : Math.max(0, refCount - claimedShare),
        podcast_listens: Array.isArray(data.podcast_listens) ? data.podcast_listens : [],
        podcast_engagement: data.podcast_engagement || {},
        completed_podcasts_count: Number(data.completed_podcasts_count || 0),
        song_listens: Array.isArray(data.song_listens) ? data.song_listens : [],
        packs_bought: Number(data.packs_bought || 0),
        claimed: Array.isArray(data.claimed) ? data.claimed : [],
        credits: typeof data.credits === 'number' ? data.credits : undefined,
        claim_result: data.claim_result ?? null,
      };
    }
  } catch {
    // Expected during local dev before rewards.php is deployed to live
  }
  return null;
}

export function isRewardClaimed(status: RewardsStatus, rewardId: RewardId, userId: string): boolean {
  const key = `reward_${rewardId}_${userId}`;
  return status.claimed.includes(key) || status.claimed.includes(rewardId);
}

export function buildReferralUrl(userId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://krowncf.com';
  return `${origin}/?ref=${encodeURIComponent(userId)}`;
}

export async function trackIncomingReferral(referrerId: string, channel = 'link'): Promise<void> {
  if (!referrerId || referrerId === 'guest') return;
  const dedupeKey = `kcf_ref_tracked_${referrerId}`;
  try {
    if (sessionStorage.getItem(dedupeKey)) return;
    sessionStorage.setItem(dedupeKey, '1');
  } catch {
    // ignore
  }
  await postRewardsApi({ action: 'track_referral', referrer_id: referrerId, channel });
}

export async function fetchRewardsStatus(userId: string): Promise<RewardsStatus> {
  const remote = await postRewardsApi({ action: 'status', user_id: userId });
  if (remote) {
    saveLocalStatus(userId, remote);
    return remote;
  }
  return loadLocalStatus(userId);
}

export async function recordShareProgress(
  userId: string,
  channel: string,
  incrementBy = 1,
): Promise<RewardsStatus> {
  const token = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const remote = await postRewardsApi({
    action: 'record_share',
    user_id: userId,
    channel,
    share_token: token,
  });
  if (remote) {
    saveLocalStatus(userId, remote);
    return remote;
  }
  const cur = loadLocalStatus(userId);
  cur.referrals_count += incrementBy;
  const claimedShare = cur.share_coins_claimed || 0;
  cur.unclaimed_share_coins = Math.max(0, cur.referrals_count - claimedShare);
  saveLocalStatus(userId, cur);
  return cur;
}

export async function recordPodcastEngagement(
  userId: string,
  episodeId: string,
  kind: 'like' | 'share' | 'comment',
  comment = '',
): Promise<RewardsStatus> {
  const remote = await postRewardsApi({
    action: 'engage_podcast',
    user_id: userId,
    episode_id: episodeId,
    kind,
    comment,
  });
  if (remote) {
    saveLocalStatus(userId, remote);
    return remote;
  }
  const cur = loadLocalStatus(userId);
  const prev = cur.podcast_engagement[episodeId] || { liked: false, shared: false, comment: '' };
  cur.podcast_engagement[episodeId] = {
    liked: kind === 'like' ? true : prev.liked,
    shared: kind === 'share' ? true : prev.shared,
    comment: kind === 'comment' && comment.trim() ? comment.trim() : prev.comment,
  };
  cur.completed_podcasts_count = countCompletedPodcasts(cur.podcast_engagement);
  saveLocalStatus(userId, cur);
  return cur;
}

export async function recordVerifiedListen(
  userId: string,
  mediaType: 'podcast' | 'song',
  targetId: string,
): Promise<RewardsStatus> {
  const remote = await postRewardsApi({
    action: 'complete_listen',
    user_id: userId,
    media_type: mediaType,
    target_id: targetId,
  });
  if (remote) {
    saveLocalStatus(userId, remote);
    return remote;
  }
  const cur = loadLocalStatus(userId);
  if (mediaType === 'podcast' && !cur.podcast_listens.includes(targetId)) {
    cur.podcast_listens = [...cur.podcast_listens, targetId];
  }
  if (mediaType === 'song' && !cur.song_listens.includes(targetId)) {
    cur.song_listens = [...cur.song_listens, targetId];
  }
  saveLocalStatus(userId, cur);
  return cur;
}

export async function claimActivityReward(
  userId: string,
  rewardId: RewardId,
): Promise<{ ok: boolean; coins: number; alreadyClaimed?: boolean; message: string; status: RewardsStatus }> {
  const coins = REWARD_COIN_AMOUNTS[rewardId];
  const remote = await postRewardsApi({
    action: 'claim',
    user_id: userId,
    reward_id: rewardId,
  });
  if (remote) {
    saveLocalStatus(userId, remote);
    if (remote.claim_result?.credited) {
      return {
        ok: true,
        coins: remote.claim_result.coins ?? coins,
        message: `+${coins} coin(s) added to your account!`,
        status: remote,
      };
    }
    return {
      ok: false,
      coins: 0,
      alreadyClaimed: Boolean(remote.claim_result?.already_claimed),
      message: remote.claim_result?.already_claimed
        ? 'You already claimed this reward.'
        : 'Complete the activity requirement first.',
      status: remote,
    };
  }

  // Local dev fallback (when rewards.php is not yet deployed to live)
  const cur = loadLocalStatus(userId);

  if (rewardId === 'share_per_person') {
    const claimedShare = cur.share_coins_claimed || 0;
    const unclaimed = Math.max(0, cur.referrals_count - claimedShare);
    if (unclaimed <= 0) {
      return {
        ok: false,
        coins: 0,
        message: 'Share with 1 person first to earn +1 coin!',
        status: cur,
      };
    }
    cur.share_coins_claimed = claimedShare + unclaimed;
    cur.unclaimed_share_coins = 0;
    saveLocalStatus(userId, cur);
    return {
      ok: true,
      coins: unclaimed,
      message: `+${unclaimed} coin${unclaimed === 1 ? '' : 's'} earned (1 person = 1 coin)!`,
      status: cur,
    };
  }

  const claimKey = `reward_${rewardId}_${userId}`;
  if (cur.claimed.includes(claimKey)) {
    return { ok: false, coins: 0, alreadyClaimed: true, message: 'Already claimed.', status: cur };
  }

  const eligible =
    (rewardId === 'share_1' && cur.referrals_count >= 1) ||
    (rewardId === 'share_20' && cur.referrals_count >= 20) ||
    (rewardId === 'share_50' && cur.referrals_count >= 50) ||
    (rewardId === 'share_100' && cur.referrals_count >= 100) ||
    (rewardId === 'podcast_listen' && cur.podcast_listens.length >= 1) ||
    (rewardId === 'podcast_engage_5' && cur.completed_podcasts_count >= 5) ||
    (rewardId === 'song_listen' && cur.song_listens.length >= 1) ||
    (rewardId === 'packs_10_bonus' && cur.packs_bought >= 10);

  if (!eligible) {
    return { ok: false, coins: 0, message: 'Complete the requirement first to claim.', status: cur };
  }

  cur.claimed = [...cur.claimed, claimKey];
  saveLocalStatus(userId, cur);
  return {
    ok: true,
    coins,
    message: `+${coins} coin(s) earned and added to your balance!`,
    status: cur,
  };
}

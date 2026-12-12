/* eslint-disable react-refresh/only-export-components */

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  fetchUserBookmarks,
  fetchUserPurchases,
  fetchLiveAccount,
  spendLiveCredit,
  toggleLiveBookmark,
  createLivePurchase,
  type CreditLedgerEntry,
  type LiveMediaItem,
  type LiveUser,
  type StudioPlanInfo,
} from '../lib/liveApi';

// Combines the live KrownCF backend user account (user_id, persistent MySQL credits,
// credit transaction ledger, bookmarks, purchases) so balances persist across all devices.

export interface DownloadRecord {
  designId: string;
  title: string;
  watermarked: boolean;
  downloadedAt: string;
}

export interface CreditPurchase {
  packId: string;
  credits: number;
  purchasedAt: string;
  reference?: string;
}

export interface MaterialsPurchase {
  courseId: string;
  reference: string;
  purchasedAt: string;
}

interface User {
  id: string;
  liveUserId?: string;
  firstname?: string;
  lastname?: string;
  username?: string;
  name: string;
  email: string;
  signedIn: boolean;
  credits: number;
  ownedDesigns: string[];
  downloadHistory: DownloadRecord[];
  purchases: CreditPurchase[];
  materials: MaterialsPurchase[];
  bookmarks: LiveMediaItem[];
  purchasedItems: LiveMediaItem[];
  ledger: CreditLedgerEntry[];
  studioPlan?: StudioPlanInfo;
}

export type CleanStatus = 'signin' | 'owned' | 'credit' | 'nocredits';

interface UserContextType {
  user: User;
  hasPaidStudioPlan: boolean;
  signIn: (email: string) => void;
  signInWithLiveUser: (
    liveUser: LiveUser,
    extra?: { credits?: number; ownedIds?: string[]; ledger?: CreditLedgerEntry[] },
  ) => Promise<void>;
  signOut: () => void;
  cleanStatus: (designId: string) => CleanStatus;
  recordDownload: (designId: string, title: string, watermarked: boolean, serverBalance?: number) => void;
  spendCreditOnServer: (
    itemId: string,
    itemName: string,
  ) => Promise<{ allowed: boolean; reason: string; credits: number; charged: number; message?: string }>;
  syncCreditsFromServer: () => Promise<number | null>;
  addCredits: (reference: string, packId: string, credits: number, serverBalance?: number) => boolean;
  addMaterials: (reference: string, courseId: string) => boolean;
  isRedeemed: (reference: string) => boolean;
  hasCredits: boolean;
  isBookmarked: (itemId: string | number) => boolean;
  toggleBookmarkItem: (item: LiveMediaItem) => Promise<{ status: 'success' | 'error' | 'signin'; message: string }>;
  isItemPurchased: (itemId: string | number) => boolean;
  recordLivePurchase: (item: LiveMediaItem, referenceId: string) => Promise<void>;
  refreshLiveAccountData: () => Promise<void>;
  canGuestDownloadFree: () => boolean;
  recordGuestFreeDownload: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

const GUEST_USER: User = {
  id: 'guest',
  name: 'Guest',
  email: '',
  signedIn: false,
  credits: 0,
  ownedDesigns: [],
  downloadHistory: [],
  purchases: [],
  materials: [],
  bookmarks: [],
  purchasedItems: [],
  ledger: [],
};

const MAX_HISTORY = 100;

function loadUser(): User {
  try {
    const saved = localStorage.getItem('user');
    if (!saved) return GUEST_USER;
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object') return GUEST_USER;
    const signedIn =
      typeof parsed.signedIn === 'boolean'
        ? parsed.signedIn
        : Boolean(parsed.user_id) || (Boolean(parsed.tier) && parsed.tier !== 'guest');
    const liveUserId = parsed.liveUserId || (parsed.user_id ? String(parsed.user_id) : undefined);
    const fullName =
      parsed.name ||
      [parsed.firstname, parsed.lastname].filter(Boolean).join(' ') ||
      parsed.username ||
      'Guest';
    return {
      ...GUEST_USER,
      ...parsed,
      id: parsed.id || liveUserId || 'guest',
      liveUserId,
      name: fullName,
      signedIn,
      credits: Number.isFinite(parsed.credits) ? Math.max(0, parsed.credits) : 0,
      ownedDesigns: Array.isArray(parsed.ownedDesigns) ? parsed.ownedDesigns : [],
      downloadHistory: Array.isArray(parsed.downloadHistory) ? parsed.downloadHistory : [],
      purchases: Array.isArray(parsed.purchases) ? parsed.purchases : [],
      materials: Array.isArray(parsed.materials) ? parsed.materials : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      purchasedItems: Array.isArray(parsed.purchasedItems) ? parsed.purchasedItems : [],
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
    };
  } catch {
    return GUEST_USER;
  }
}

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User>(loadUser);

  useEffect(() => {
    try {
      localStorage.setItem('user', JSON.stringify(user));
    } catch {
      // ignore
    }
  }, [user]);

  const refreshLiveAccountData = useCallback(async () => {
    const uid = user.liveUserId || (user.signedIn && user.id !== 'guest' ? user.id : '');
    if (!user.signedIn || (!uid && !user.email)) return;
    try {
      const [bookmarks, purchasedItems, account] = await Promise.all([
        uid ? fetchUserBookmarks(uid) : Promise.resolve([]),
        uid ? fetchUserPurchases(uid) : Promise.resolve([]),
        fetchLiveAccount(uid, user.email),
      ]);
      setUser((current) => {
        const ownedSet = new Set([
          ...current.ownedDesigns,
          ...purchasedItems.map((i) => String(i.id)),
          ...(account?.owned_ids || []),
        ]);
        return {
          ...current,
          credits: account ? account.credits : current.credits,
          ledger: account ? account.ledger : current.ledger,
          studioPlan: account?.studio_plan ?? current.studioPlan,
          bookmarks,
          purchasedItems,
          ownedDesigns: Array.from(ownedSet),
        };
      });
    } catch (err) {
      console.warn('refreshLiveAccountData error:', err);
    }
  }, [user.liveUserId, user.id, user.email, user.signedIn]);

  useEffect(() => {
    if (user.signedIn && (user.liveUserId || user.email)) {
      void refreshLiveAccountData();
    }
  }, [user.signedIn, user.liveUserId, user.email, refreshLiveAccountData]);

  const syncCreditsFromServer = useCallback(async (): Promise<number | null> => {
    const uid = user.liveUserId || (user.signedIn && user.id !== 'guest' ? user.id : '');
    if (!user.signedIn || (!uid && !user.email)) return null;
    const account = await fetchLiveAccount(uid, user.email);
    if (!account) return null;
    setUser((current) => {
      const ownedSet = new Set([...current.ownedDesigns, ...account.owned_ids]);
      return {
        ...current,
        credits: account.credits,
        ledger: account.ledger,
        studioPlan: account.studio_plan ?? current.studioPlan,
        ownedDesigns: Array.from(ownedSet),
      };
    });
    return account.credits;
  }, [user.liveUserId, user.id, user.email, user.signedIn]);

  const signInWithLiveUser = async (
    liveUser: LiveUser,
    extra?: { credits?: number; ownedIds?: string[]; ledger?: CreditLedgerEntry[] },
  ) => {
    const uid = String(liveUser.user_id);
    const fullName =
      [liveUser.firstname, liveUser.lastname].filter(Boolean).join(' ').trim() ||
      liveUser.username ||
      liveUser.email.split('@')[0] ||
      'Creative';

    const [bookmarks, purchasedItems, account] = await Promise.all([
      fetchUserBookmarks(uid),
      fetchUserPurchases(uid),
      fetchLiveAccount(uid, liveUser.email),
    ]);

    const resolvedCredits =
      account?.credits ??
      extra?.credits ??
      (typeof liveUser.credits === 'number' ? liveUser.credits : 0);

    setUser((current) => {
      const isSameUser = current.liveUserId === uid;
      const ownedSet = new Set([
        ...(isSameUser ? current.ownedDesigns : []),
        ...purchasedItems.map((i) => String(i.id)),
        ...(extra?.ownedIds || []),
        ...(account?.owned_ids || []),
      ]);
      return {
        ...GUEST_USER,
        ...(isSameUser ? current : {}),
        id: uid,
        liveUserId: uid,
        firstname: liveUser.firstname,
        lastname: liveUser.lastname,
        username: liveUser.username,
        name: fullName,
        email: liveUser.email || '',
        signedIn: true,
        credits: resolvedCredits,
        ledger: account?.ledger || extra?.ledger || [],
        studioPlan: account?.studio_plan ?? { plan_id: 'free', active: false, expires_at: null },
        bookmarks,
        purchasedItems,
        ownedDesigns: Array.from(ownedSet),
      };
    });
  };

  const signIn = (email: string) => {
    setUser((current) => ({
      ...current,
      id: email || current.id || `user-${Date.now()}`,
      name: email.split('@')[0] || current.name || 'Creative',
      email: email || current.email,
      signedIn: true,
    }));
  };

  const signOut = () => {
    setUser(GUEST_USER);
    try {
      localStorage.removeItem('user');
    } catch {
      // ignore
    }
  };

  const cleanStatus = (designId: string): CleanStatus => {
    if (!user.signedIn) return 'signin';
    if (
      user.ownedDesigns.includes(String(designId)) ||
      user.purchasedItems.some((p) => String(p.id) === String(designId))
    ) {
      return 'owned';
    }
    return user.credits > 0 ? 'credit' : 'nocredits';
  };

  const recordDownload = (designId: string, title: string, watermarked: boolean, serverBalance?: number) => {
    setUser((current) => {
      const idStr = String(designId);
      const firstCleanDownload = !watermarked && !current.ownedDesigns.includes(idStr);
      const record: DownloadRecord = {
        designId: idStr,
        title,
        watermarked,
        downloadedAt: new Date().toISOString(),
      };
      const nextCredits =
        typeof serverBalance === 'number'
          ? Math.max(0, serverBalance)
          : firstCleanDownload
            ? Math.max(0, current.credits - 1)
            : current.credits;
      return {
        ...current,
        credits: nextCredits,
        ownedDesigns: firstCleanDownload ? [...current.ownedDesigns, idStr] : current.ownedDesigns,
        downloadHistory: [record, ...current.downloadHistory].slice(0, MAX_HISTORY),
      };
    });
  };

  const spendCreditOnServer = async (itemId: string, itemName: string) => {
    const uid = user.liveUserId || (user.signedIn && user.id !== 'guest' ? user.id : '');
    if (!user.signedIn || !uid) {
      return { allowed: false, reason: 'signin_required', credits: 0, charged: 0 };
    }
    const res = await spendLiveCredit(uid, itemId, itemName);
    if (res.allowed) {
      setUser((current) => {
        const idStr = String(itemId);
        const ownedSet = new Set([...current.ownedDesigns, idStr]);
        return {
          ...current,
          credits: res.credits,
          ownedDesigns: Array.from(ownedSet),
        };
      });
    } else if (Number.isFinite(res.credits)) {
      setUser((current) => ({ ...current, credits: res.credits }));
    }
    return res;
  };

  const isRedeemed = (reference: string) =>
    user.purchases.some((p) => p.reference === reference) ||
    user.materials.some((m) => m.reference === reference);

  const addCredits = (reference: string, packId: string, credits: number, serverBalance?: number) => {
    if (isRedeemed(reference)) {
      if (typeof serverBalance === 'number') {
        setUser((current) => ({ ...current, credits: Math.max(0, serverBalance) }));
      }
      return false;
    }
    setUser((current) => {
      if (current.purchases.some((p) => p.reference === reference)) return current;
      return {
        ...current,
        credits: typeof serverBalance === 'number' ? Math.max(0, serverBalance) : current.credits + credits,
        purchases: [{ packId, credits, reference, purchasedAt: new Date().toISOString() }, ...current.purchases],
      };
    });
    return true;
  };

  const addMaterials = (reference: string, courseId: string) => {
    if (isRedeemed(reference)) return false;
    setUser((current) => {
      if (current.materials.some((m) => m.reference === reference)) return current;
      return {
        ...current,
        materials: [{ courseId, reference, purchasedAt: new Date().toISOString() }, ...current.materials],
      };
    });
    return true;
  };

  const isBookmarked = (itemId: string | number) =>
    user.bookmarks.some((b) => String(b.id) === String(itemId));

  const toggleBookmarkItem = async (
    item: LiveMediaItem,
  ): Promise<{ status: 'success' | 'error' | 'signin'; message: string }> => {
    if (!user.signedIn) {
      return { status: 'signin', message: 'Please sign in to bookmark items' };
    }
    const already = isBookmarked(item.id);
    const actionType = already ? 'remove' : 'add';

    setUser((current) => ({
      ...current,
      bookmarks: already
        ? current.bookmarks.filter((b) => String(b.id) !== String(item.id))
        : [item, ...current.bookmarks],
    }));

    if (user.liveUserId) {
      const res = await toggleLiveBookmark(actionType, item.id, user.liveUserId);
      if (res.status === 'error') {
        return { status: 'error', message: res.message || 'Failed to update bookmark' };
      }
      return {
        status: 'success',
        message: already ? 'Removed from bookmarks' : 'Added to bookmarks',
      };
    }

    return {
      status: 'success',
      message: already ? 'Removed from bookmarks' : 'Added to bookmarks',
    };
  };

  const isItemPurchased = (itemId: string | number) =>
    user.purchasedItems.some((p) => String(p.id) === String(itemId)) ||
    user.ownedDesigns.includes(String(itemId));

  const recordLivePurchase = async (item: LiveMediaItem, referenceId: string) => {
    setUser((current) => {
      const alreadyPurchased = current.purchasedItems.some((p) => String(p.id) === String(item.id));
      const alreadyOwned = current.ownedDesigns.includes(String(item.id));
      return {
        ...current,
        purchasedItems: alreadyPurchased ? current.purchasedItems : [item, ...current.purchasedItems],
        ownedDesigns: alreadyOwned ? current.ownedDesigns : [...current.ownedDesigns, String(item.id)],
      };
    });
    if (user.liveUserId) {
      await createLivePurchase(user.liveUserId, item.id, referenceId);
    }
  };

  const canGuestDownloadFree = () => false;
  const recordGuestFreeDownload = () => {};

  const hasCredits = user.signedIn && user.credits > 0;
  const hasPaidStudioPlan = Boolean(
    user.signedIn &&
      user.studioPlan?.active &&
      (user.studioPlan.plan_id === 'studio_creator' || user.studioPlan.plan_id === 'studio_pro'),
  );

  return (
    <UserContext.Provider
      value={{
        user,
        hasPaidStudioPlan,
        signIn,
        signInWithLiveUser,
        signOut,
        cleanStatus,
        recordDownload,
        spendCreditOnServer,
        syncCreditsFromServer,
        addCredits,
        addMaterials,
        isRedeemed,
        hasCredits,
        isBookmarked,
        toggleBookmarkItem,
        isItemPurchased,
        recordLivePurchase,
        refreshLiveAccountData,
        canGuestDownloadFree,
        recordGuestFreeDownload,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
};

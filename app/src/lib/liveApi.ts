// Live Backend API client for https://krowncf.com/admin/web_api
// Connects the new Krown Creative Factory UI to the live MySQL/PHP backend.

export const LIVE_API_BASE = 'https://krowncf.com/admin/web_api';

export interface LiveHomeContent {
  banner: string;
  mobile_banner: string;
  banner_type: string;
  banner_text: string;
  caption_image: string;
  caption_text: string;
}

export interface LiveCategory {
  id: string;
  name: string;
  image: string;
  slug: string;
  is_free?: boolean;
  credit_cost?: number;
}

export interface LiveCollection {
  id: string;
  name: string;
  image: string;
  slug: string;
}

export interface LiveMediaItem {
  id: string;
  name: string;
  tags: string;
  description: string;
  preview_image: string;
  date_added: string;
  is_free?: boolean;
  credit_cost?: number;
  pricing_source?: string;
  studio_token?: string;
}

export interface LiveMediaItemDetail {
  id: string;
  name: string;
  tags: string;
  description: string;
  images: string[];
  media?: string;
  date_added: string;
  category: string;
  category_id?: number;
  collection: string;
  download_count: string;
  price: string;
  views: string;
  fileType: string;
  is_free?: boolean;
  credit_cost?: number;
  pricing_source?: string;
  studio_token?: string;
}

export interface CreditLedgerEntry {
  id: number;
  delta: number;
  balance_after: number;
  reason: string;
  reference: string;
  item_id?: string | null;
  amount?: string | null;
  currency?: string | null;
  status: string;
  meta?: string | null;
  created_at: string;
}

export interface LiveUser {
  user_id: string;
  firstname: string;
  lastname: string;
  email: string;
  username?: string;
  user_role?: string;
  credits?: number;
}

/**
 * Exact mapping from UI category slugs (and legacy URL slugs) to the exact
 * `categories.name` values stored in the live MySQL database.
 */
const SLUG_TO_DB_CATEGORY_NAME: Record<string, string> = {
  'workers-day': "Worker's Day",
  "worker's-day": "Worker's Day",
  'womens-day': "Women's Day",
  "women's-day": "Women's Day",
  'wedding-ivs': "Wedding I.V's",
  "wedding-i.v's": "Wedding I.V's",
  'vector-illustrations': 'Vector Illustrations',
  'valentines-day': "Valentine's Day",
  "valentine's-day": "Valentine's Day",
  'teachers-day': "Teacher's Day",
  "teacher's-day": "Teacher's Day",
  posters: 'Posters',
  png: 'Pngs',
  pngs: 'Pngs',
  'party-flyers': 'Party Flyers',
  nigeria: 'Nigeria',
  muslim: 'Muslim',
  'music-covers': 'Music Covers',
  'happy-new-year': 'Happy New Year',
  halloween: 'Halloween',
  fonts: 'Fonts',
  festivities: 'Festivities',
  'fathers-day': "Father's Day",
  "father's-day": "Father's Day",
  'easter-design': 'Easter Designs',
  'easter-designs': 'Easter Designs',
  'church-flyers': 'church Flyers',
  christmas: 'Christmas',
  cameroon: 'Cameroon',
  'birthday-designs': 'Birthday Designs ',
  'birthday-designs-': 'Birthday Designs ',
  'african-celebrities': 'African Celebrity Pngs',
  'african-celebrity-pngs': 'African Celebrity Pngs',
  '3d-pngs': '3D Pngs',
};

/**
 * Maps any live DB category name back to the canonical UI slug used in `/categories/:slug`.
 */
export function categoryNameToSlug(name: string): string {
  const clean = name.trim().toLowerCase();
  for (const [slug, dbName] of Object.entries(SLUG_TO_DB_CATEGORY_NAME)) {
    if (dbName.trim().toLowerCase() === clean && !slug.includes("'") && !slug.endsWith('-')) {
      return slug;
    }
  }
  return clean
    .replace(/['.]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/**
 * Resolves a URL slug or category name to the exact `categoryName` expected by `getCategoryItems.php`.
 */
export function resolveDbCategoryName(slugOrName: string): string {
  const decoded = decodeURIComponent(slugOrName);
  const lower = decoded.trim().toLowerCase();
  if (SLUG_TO_DB_CATEGORY_NAME[lower]) {
    return SLUG_TO_DB_CATEGORY_NAME[lower];
  }
  const normalizedSlug = lower.replace(/\s+/g, '-');
  if (SLUG_TO_DB_CATEGORY_NAME[normalizedSlug]) {
    return SLUG_TO_DB_CATEGORY_NAME[normalizedSlug];
  }
  // Legacy live site URLs replaced spaces with '-'
  const withSpaces = decoded.replace(/-/g, ' ');
  const withSpacesLower = withSpaces.trim().toLowerCase();
  for (const dbName of Object.values(SLUG_TO_DB_CATEGORY_NAME)) {
    if (dbName.trim().toLowerCase() === withSpacesLower) {
      return dbName;
    }
  }
  return withSpaces;
}

/**
 * Resolves a collection slug or name to the exact `collectionName` in the live DB.
 */
const SLUG_TO_DB_COLLECTION_NAME: Record<string, string> = {
  'party-collection': 'Party Collection',
  'music-cover-collection': 'Music Cover Collection',
  'social-media-collection': 'Social Media Collection',
  'business-stationaries': 'Business Stationaries ',
  'business-stationaries-': 'Business Stationaries ',
};

export function collectionNameToSlug(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

export function resolveDbCollectionName(slugOrName: string): string {
  const decoded = decodeURIComponent(slugOrName);
  const lower = decoded.trim().toLowerCase().replace(/\s+/g, '-');
  if (SLUG_TO_DB_COLLECTION_NAME[lower]) {
    return SLUG_TO_DB_COLLECTION_NAME[lower];
  }
  return decoded.replace(/-/g, ' ');
}

/**
 * Parses `tags` from the live DB (which may be "#Raven #Witch #3d" or "flyer, church, psd")
 * into clean tag tokens without leading `#`.
 */
export function parseLiveTags(rawTags: string | undefined | null): string[] {
  if (!rawTags) return [];
  return rawTags
    .split(/[\s,#$]+/)
    .map((t) => t.trim().replace(/^#+/, ''))
    .filter((t) => t.length > 0);
}

/**
 * Extracts the live database `item_id` (32-char MD5 hex hash or trailing ID)
 * from `/design/855dc970744488abb7c4273522fe06fa` or `/item/Some-Name-855dc970744488abb7c4273522fe06fa`.
 */
export function extractLiveItemId(param: string | undefined): string | null {
  if (!param) return null;
  const decoded = decodeURIComponent(param).trim();
  // Direct 32-char hex item_id
  if (/^[a-f0-9]{16,64}$/i.test(decoded)) {
    return decoded;
  }
  // Trailing 32-char hex item_id from legacy `/item/Title-With-Dashes-<32hex>`
  const trailingHex = decoded.match(/([a-f0-9]{16,64})$/i);
  if (trailingHex) {
    return trailingHex[1];
  }
  return null;
}

function buildFormData(fields: Record<string, string | number>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    fd.append(k, String(v));
  }
  return fd;
}

// Simple in-memory cache for fast navigation
const apiCache = new Map<string, { data: unknown; expires: number }>();
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes

function getCached<T>(key: string): T | null {
  const hit = apiCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.data as T;
  return null;
}

function setCached(key: string, data: unknown) {
  apiCache.set(key, { data, expires: Date.now() + CACHE_TTL_MS });
}

export async function fetchHomeContent(): Promise<LiveHomeContent | null> {
  const cacheKey = 'homeContent';
  const cached = getCached<LiveHomeContent>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getHomeContent`);
    const data = await res.json();
    if (data?.status === 'success' && data.content) {
      setCached(cacheKey, data.content);
      return data.content as LiveHomeContent;
    }
  } catch (err) {
    console.warn('fetchHomeContent error:', err);
  }
  return null;
}

export async function fetchLiveCategories(): Promise<LiveCategory[]> {
  const cacheKey = 'liveCategories';
  const cached = getCached<LiveCategory[]>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getCategories`);
    const data = await res.json();
    if (data?.status === 'success' && Array.isArray(data.categories)) {
      const result: LiveCategory[] = data.categories.map(
        (c: { id: string; name: string; image: string; is_free?: boolean; credit_cost?: number }) => ({
          id: String(c.id),
          name: c.name,
          image: c.image,
          slug: categoryNameToSlug(c.name),
          is_free: Boolean(c.is_free),
          credit_cost: typeof c.credit_cost === 'number' ? c.credit_cost : c.is_free ? 0 : 1,
        }),
      );
      setCached(cacheKey, result);
      return result;
    }
  } catch (err) {
    console.warn('fetchLiveCategories error:', err);
  }
  return [];
}

export async function fetchPopularCategories(): Promise<LiveCategory[]> {
  const cacheKey = 'popularCategories';
  const cached = getCached<LiveCategory[]>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getPopularCategories`);
    const data = await res.json();
    if (data?.status === 'success' && Array.isArray(data.categories)) {
      const result: LiveCategory[] = data.categories.map(
        (c: { id: string; name: string; image: string; is_free?: boolean; credit_cost?: number }) => ({
          id: String(c.id),
          name: c.name,
          image: c.image,
          slug: categoryNameToSlug(c.name),
          is_free: Boolean(c.is_free),
          credit_cost: typeof c.credit_cost === 'number' ? c.credit_cost : c.is_free ? 0 : 1,
        }),
      );
      setCached(cacheKey, result);
      return result;
    }
  } catch (err) {
    console.warn('fetchPopularCategories error:', err);
  }
  return [];
}

export async function fetchLiveCollections(): Promise<LiveCollection[]> {
  const cacheKey = 'liveCollections';
  const cached = getCached<LiveCollection[]>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getCollections`);
    const data = await res.json();
    if (data?.status === 'success' && Array.isArray(data.collections)) {
      const result: LiveCollection[] = data.collections.map((c: { id: string; name: string; image: string }) => ({
        id: String(c.id),
        name: c.name,
        image: c.image,
        slug: collectionNameToSlug(c.name),
      }));
      setCached(cacheKey, result);
      return result;
    }
  } catch (err) {
    console.warn('fetchLiveCollections error:', err);
  }
  return [];
}

export async function fetchCategoryItems(
  slugOrCategoryName: string,
  page = 1,
): Promise<{ items: LiveMediaItem[]; moreCategories: LiveCategory[]; dbCategoryName: string }> {
  const dbCategoryName = resolveDbCategoryName(slugOrCategoryName);
  const cacheKey = `catItems:${dbCategoryName}:${page}`;
  const cached = getCached<{ items: LiveMediaItem[]; moreCategories: LiveCategory[]; dbCategoryName: string }>(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(`${LIVE_API_BASE}/getCategoryItems`, {
      method: 'POST',
      body: buildFormData({ categoryName: dbCategoryName, page }),
    });
    const data = await res.json();
    if (data?.status === 'success') {
      const items: LiveMediaItem[] = Array.isArray(data.items) ? data.items : [];
      const moreCategories: LiveCategory[] = Array.isArray(data.more_categories)
        ? data.more_categories.map((c: { id: string; name: string; image: string }) => ({
            id: String(c.id),
            name: c.name,
            image: c.image,
            slug: categoryNameToSlug(c.name),
          }))
        : [];
      const result = { items, moreCategories, dbCategoryName };
      setCached(cacheKey, result);
      return result;
    }
  } catch (err) {
    console.warn('fetchCategoryItems error:', err);
  }
  return { items: [], moreCategories: [], dbCategoryName };
}

export async function fetchCollectionItems(
  slugOrCollectionName: string,
  page = 1,
): Promise<{ items: LiveMediaItem[]; moreCategories: LiveCollection[]; dbCollectionName: string }> {
  const dbCollectionName = resolveDbCollectionName(slugOrCollectionName);
  const cacheKey = `colItems:${dbCollectionName}:${page}`;
  const cached = getCached<{ items: LiveMediaItem[]; moreCategories: LiveCollection[]; dbCollectionName: string }>(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(`${LIVE_API_BASE}/getCollectionItems`, {
      method: 'POST',
      body: buildFormData({ collectionName: dbCollectionName, page }),
    });
    const data = await res.json();
    if (data?.status === 'success') {
      const items: LiveMediaItem[] = Array.isArray(data.items) ? data.items : [];
      const moreCategories: LiveCollection[] = Array.isArray(data.more_categories)
        ? data.more_categories.map((c: { id: string; name: string; image: string }) => ({
            id: String(c.id),
            name: c.name,
            image: c.image,
            slug: collectionNameToSlug(c.name),
          }))
        : [];
      const result = { items, moreCategories, dbCollectionName };
      setCached(cacheKey, result);
      return result;
    }
  } catch (err) {
    console.warn('fetchCollectionItems error:', err);
  }
  return { items: [], moreCategories: [], dbCollectionName };
}

export async function fetchLatestItems(): Promise<LiveMediaItem[]> {
  const cacheKey = 'latestItems';
  const cached = getCached<LiveMediaItem[]>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getLatestItems`);
    const data = await res.json();
    if (data?.status === 'success' && Array.isArray(data.items)) {
      setCached(cacheKey, data.items);
      return data.items;
    }
  } catch (err) {
    console.warn('fetchLatestItems error:', err);
  }
  return [];
}

export async function fetchPopularItems(): Promise<LiveMediaItem[]> {
  const cacheKey = 'popularItems';
  const cached = getCached<LiveMediaItem[]>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getPopularItems`);
    const data = await res.json();
    if (data?.status === 'success' && Array.isArray(data.items)) {
      setCached(cacheKey, data.items);
      return data.items;
    }
  } catch (err) {
    console.warn('fetchPopularItems error:', err);
  }
  return [];
}

export async function fetchAllLiveItems(page = 1): Promise<LiveMediaItem[]> {
  const cacheKey = `allItems:${page}`;
  const cached = getCached<LiveMediaItem[]>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getAllItems`, {
      method: 'POST',
      body: buildFormData({ page }),
    });
    const data = await res.json();
    if (data?.status === 'success' && Array.isArray(data.items)) {
      setCached(cacheKey, data.items);
      return data.items;
    }
  } catch (err) {
    console.warn('fetchAllLiveItems error:', err);
  }
  return [];
}

export async function fetchLiveItemDetail(
  id: string | number,
): Promise<{ item: LiveMediaItemDetail; relatedItems: LiveMediaItem[] } | null> {
  const cacheKey = `itemDetail:${id}`;
  const cached = getCached<{ item: LiveMediaItemDetail; relatedItems: LiveMediaItem[] }>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getItem`, {
      method: 'POST',
      body: buildFormData({ id }),
    });
    const data = await res.json();
    if (data?.status === 'success' && data.item && data.item.id && data.item.name) {
      const result = {
        item: data.item as LiveMediaItemDetail,
        relatedItems: Array.isArray(data.relatedItems) ? (data.relatedItems as LiveMediaItem[]) : [],
      };
      setCached(cacheKey, result);
      return result;
    }
  } catch (err) {
    console.warn('fetchLiveItemDetail error:', err);
  }
  return null;
}

export async function fetchSearchResults(
  search: string,
  type: 'name' | 'tags' = 'name',
  page = 1,
): Promise<LiveMediaItem[]> {
  if (!search.trim()) return [];
  const cacheKey = `search:${type}:${search.trim().toLowerCase()}:${page}`;
  const cached = getCached<LiveMediaItem[]>(cacheKey);
  if (cached) return cached;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getSearchResults`, {
      method: 'POST',
      body: buildFormData({ search: search.trim(), type, page }),
    });
    const data = await res.json();
    if (data?.status === 'success' && Array.isArray(data.items)) {
      setCached(cacheKey, data.items);
      return data.items;
    }
  } catch (err) {
    console.warn('fetchSearchResults error:', err);
  }
  return [];
}

export async function loginLiveUser(
  usernameOrEmail: string,
  password: string,
): Promise<{
  status: 'success' | 'error';
  message: string;
  user?: LiveUser;
  credits?: number;
  owned_ids?: string[];
  ledger?: CreditLedgerEntry[];
}> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/login`, {
      method: 'POST',
      body: buildFormData({ username: usernameOrEmail.trim(), password }),
    });
    const data = await res.json();
    return {
      status: data?.status === 'success' ? 'success' : 'error',
      message: data?.message || 'Unable to sign in',
      user: data?.user,
      credits: typeof data?.credits === 'number' ? data.credits : data?.user?.credits,
      owned_ids: Array.isArray(data?.owned_ids) ? data.owned_ids : undefined,
      ledger: Array.isArray(data?.ledger) ? data.ledger : undefined,
    };
  } catch {
    return { status: 'error', message: 'Network error while signing in. Please try again.' };
  }
}

export async function signupLiveUser(params: {
  firstname: string;
  lastname: string;
  email: string;
  username: string;
  password: string;
  confirm: string;
}): Promise<{
  status: 'success' | 'error';
  message: string;
  user?: LiveUser;
  credits?: number;
  welcome_credit_granted?: boolean;
}> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/signup`, {
      method: 'POST',
      body: buildFormData(params),
    });
    const data = await res.json();
    return {
      status: data?.status === 'success' ? 'success' : 'error',
      message: data?.message || 'Unable to create account',
      user: data?.user,
      credits: typeof data?.credits === 'number' ? data.credits : data?.user?.credits,
      welcome_credit_granted: Boolean(data?.welcome_credit_granted),
    };
  } catch {
    return { status: 'error', message: 'Network error while creating account. Please try again.' };
  }
}

export interface StudioPlanInfo {
  plan_id: 'free' | 'studio_creator' | 'studio_pro';
  active: boolean;
  expires_at: string | null;
}

export async function fetchLiveAccount(
  userId: string,
  email?: string,
): Promise<{
  status: 'success' | 'error';
  credits: number;
  owned_ids: string[];
  ledger: CreditLedgerEntry[];
  studio_plan?: StudioPlanInfo;
} | null> {
  if (!userId && !email) return null;
  try {
    const res = await fetch(`${LIVE_API_BASE}/getUserAccount`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, email: email || '' }),
    });
    const data = await res.json();
    if (data?.status === 'success') {
      const sp = data.studio_plan;
      return {
        status: 'success',
        credits: Number.isFinite(data.credits) ? Number(data.credits) : 0,
        owned_ids: Array.isArray(data.owned_ids) ? data.owned_ids.map(String) : [],
        ledger: Array.isArray(data.ledger) ? data.ledger : [],
        studio_plan:
          sp && typeof sp === 'object'
            ? {
                plan_id: sp.plan_id === 'studio_creator' || sp.plan_id === 'studio_pro' ? sp.plan_id : 'free',
                active: Boolean(sp.active),
                expires_at: sp.expires_at ? String(sp.expires_at) : null,
              }
            : { plan_id: 'free', active: false, expires_at: null },
      };
    }
  } catch (err) {
    console.warn('fetchLiveAccount error:', err);
  }
  return null;
}

export async function spendLiveCredit(
  userId: string,
  itemId: string,
  itemName?: string,
): Promise<{
  allowed: boolean;
  reason: string;
  credits: number;
  charged: number;
  message?: string;
}> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/spendCredit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, item_id: itemId, item_name: itemName || '' }),
    });
    const data = await res.json().catch(() => null);
    if (data) {
      return {
        allowed: Boolean(data.allowed),
        reason: String(data.reason || (data.allowed ? 'ok' : 'error')),
        credits: Number.isFinite(data.credits) ? Number(data.credits) : 0,
        charged: Number.isFinite(data.charged) ? Number(data.charged) : 0,
        message: data.message,
      };
    }
  } catch (err) {
    console.warn('spendLiveCredit error:', err);
  }
  return { allowed: false, reason: 'network_error', credits: 0, charged: 0, message: 'Network error' };
}

export async function submitLiveInquiry(payload: Record<string, string>): Promise<{
  status: 'success' | 'error';
  message: string;
  email_sent?: boolean;
  inquiry_id?: number;
}> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/submitInquiry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.status === 'success') {
      return {
        status: 'success',
        message: data.message || 'Submitted successfully to Info@krowncf.com.',
        email_sent: Boolean(data.email_sent),
        inquiry_id: data.inquiry_id,
      };
    }
    return {
      status: 'error',
      message: data?.message || 'Unable to submit request. Please try again or email Info@krowncf.com.',
    };
  } catch {
    return {
      status: 'error',
      message: 'Network error while sending request. Please try again or email Info@krowncf.com.',
    };
  }
}

export async function forgotPasswordLive(email: string): Promise<{ status: 'success' | 'error'; message: string }> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/forgotPassword`, {
      method: 'POST',
      body: buildFormData({ email: email.trim() }),
    });
    const data = await res.json();
    return {
      status: data?.status === 'success' ? 'success' : 'error',
      message: data?.message || 'Request processed',
    };
  } catch {
    return { status: 'error', message: 'Network error. Please try again.' };
  }
}

export async function resetPasswordLive(
  token: string,
  password: string,
): Promise<{ status: 'success' | 'error'; message: string; email?: string }> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/resetPassword`, {
      method: 'POST',
      body: buildFormData({ token, password }),
    });
    const data = await res.json();
    return {
      status: data?.status === 'success' ? 'success' : 'error',
      message: data?.message || 'Password reset complete',
      email: data?.email,
    };
  } catch {
    return { status: 'error', message: 'Network error. Please try again.' };
  }
}

export async function toggleLiveBookmark(
  actionType: 'add' | 'remove',
  itemId: string | number,
  userId: string | number,
): Promise<{ status: 'success' | 'error'; message: string }> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/doBookmark`, {
      method: 'POST',
      body: buildFormData({ actionType, id: itemId, user_id: userId }),
    });
    const data = await res.json();
    return {
      status: data?.status === 'success' ? 'success' : 'error',
      message: data?.message || '',
    };
  } catch {
    return { status: 'error', message: 'Failed to update bookmark' };
  }
}

export async function fetchUserBookmarks(userId: string | number): Promise<LiveMediaItem[]> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/getBookmarks`, {
      method: 'POST',
      body: buildFormData({ user_id: userId }),
    });
    const data = await res.json();
    if (data?.status === 'success' && Array.isArray(data.items)) {
      return data.items;
    }
  } catch (err) {
    console.warn('fetchUserBookmarks error:', err);
  }
  return [];
}

export async function fetchUserPurchases(userId: string | number): Promise<LiveMediaItem[]> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/getPurchases`, {
      method: 'POST',
      body: buildFormData({ user_id: userId }),
    });
    const data = await res.json();
    if (data?.status === 'success' && Array.isArray(data.items)) {
      return data.items;
    }
  } catch (err) {
    console.warn('fetchUserPurchases error:', err);
  }
  return [];
}

export async function createLivePurchase(
  userId: string | number,
  itemId: string | number,
  referenceId: string,
): Promise<{ status: 'success' | 'error'; message: string }> {
  try {
    const res = await fetch(`${LIVE_API_BASE}/createPurchase`, {
      method: 'POST',
      body: buildFormData({ user_id: userId, item_id: itemId, reference_id: referenceId }),
    });
    const data = await res.json();
    return {
      status: data?.status === 'success' ? 'success' : 'error',
      message: data?.message || '',
    };
  } catch {
    return { status: 'error', message: 'Failed to record purchase' };
  }
}

/**
 * Downloads the actual design file (`.psd`, `.zip`, `.png`, `.ttf`, etc.) from `createDownload.php`
 * and triggers a browser file download.
 */
export class LiveDownloadError extends Error {
  code: string;
  credits?: number;
  constructor(code: string, message: string, credits?: number) {
    super(message);
    this.code = code;
    this.credits = credits;
  }
}

/**
 * Fetches an editable flyer template package for KrownCF Studio preview editing
 * WITHOUT charging credits upfront. Payment (1 credit) is enforced on final export.
 */
export async function fetchStudioTemplateBlob(params: {
  itemId: string | number;
  studioToken?: string;
  onProgress?: (percent: number) => void;
}): Promise<Blob> {
  const { itemId, studioToken = '', onProgress } = params;
  const response = await fetch(`${LIVE_API_BASE}/getStudioTemplate`, {
    method: 'POST',
    body: buildFormData({ item_id: itemId, token: studioToken }),
  });

  if (!response.ok) {
    throw new Error(`Studio template endpoint returned ${response.status}`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json') || contentType.includes('text/html')) {
    throw new Error('Studio template endpoint did not return binary package');
  }

  const contentLength = Number(response.headers.get('content-length') || 0);
  if (response.body && contentLength > 0 && onProgress) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let receivedLength = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        receivedLength += value.length;
        onProgress(Math.min(100, Math.round((receivedLength * 100) / contentLength)));
      }
    }
    return new Blob(chunks as BlobPart[]);
  }
  onProgress?.(60);
  const blob = await response.blob();
  onProgress?.(100);
  return blob;
}

export async function fetchLiveMediaBlob(params: {
  userId: string | number;
  itemId: string | number;
  onProgress?: (percent: number) => void;
}): Promise<{ blob: Blob; credits?: number; charged?: number; reason?: string }> {
  const { userId, itemId, onProgress } = params;

  const response = await fetch(`${LIVE_API_BASE}/createDownload`, {
    method: 'POST',
    body: buildFormData({ user_id: userId || 'none', item_id: itemId }),
  });

  if (!response.ok) {
    const errJson = await response.json().catch(() => null);
    const reason =
      errJson?.reason ||
      (response.status === 401 ? 'signin_required' : response.status === 402 ? 'insufficient_credits' : 'download_failed');
    throw new LiveDownloadError(
      reason,
      errJson?.message || `Download failed with status ${response.status}`,
      typeof errJson?.credits === 'number' ? errJson.credits : undefined,
    );
  }

  const hdrCredits = response.headers.get('X-KCF-Credits');
  const hdrCharged = response.headers.get('X-KCF-Charged');
  const hdrReason = response.headers.get('X-KCF-Reason') || undefined;

  const contentLength = Number(response.headers.get('content-length') || 0);
  let blob: Blob;

  if (response.body && contentLength > 0 && onProgress) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let receivedLength = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        receivedLength += value.length;
        onProgress(Math.min(100, Math.round((receivedLength * 100) / contentLength)));
      }
    }
    blob = new Blob(chunks as BlobPart[]);
  } else {
    onProgress?.(50);
    blob = await response.blob();
    onProgress?.(100);
  }

  return {
    blob,
    credits: hdrCredits !== null ? Number(hdrCredits) : undefined,
    charged: hdrCharged !== null ? Number(hdrCharged) : undefined,
    reason: hdrReason,
  };
}

export async function downloadLiveMediaItem(params: {
  userId: string | number;
  itemId: string | number;
  itemName: string;
  fileType?: string;
  onProgress?: (percent: number) => void;
}): Promise<{ credits?: number; charged?: number; reason?: string }> {
  const { userId, itemId, itemName, fileType = 'zip', onProgress } = params;

  const response = await fetch(`${LIVE_API_BASE}/createDownload`, {
    method: 'POST',
    body: buildFormData({ user_id: userId || 'none', item_id: itemId }),
  });

  if (!response.ok) {
    const errJson = await response.json().catch(() => null);
    const reason =
      errJson?.reason ||
      (response.status === 401 ? 'signin_required' : response.status === 402 ? 'insufficient_credits' : 'download_failed');
    throw new LiveDownloadError(
      reason,
      errJson?.message || `Download failed with status ${response.status}`,
      typeof errJson?.credits === 'number' ? errJson.credits : undefined,
    );
  }

  const hdrCredits = response.headers.get('X-KCF-Credits');
  const hdrCharged = response.headers.get('X-KCF-Charged');
  const hdrReason = response.headers.get('X-KCF-Reason') || undefined;

  const contentLength = Number(response.headers.get('content-length') || 0);
  let blob: Blob;

  if (response.body && contentLength > 0 && onProgress) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let receivedLength = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        receivedLength += value.length;
        onProgress(Math.min(100, Math.round((receivedLength * 100) / contentLength)));
      }
    }
    blob = new Blob(chunks as BlobPart[]);
  } else {
    onProgress?.(50);
    blob = await response.blob();
    onProgress?.(100);
  }

  const cleanExt = fileType.replace(/^\./, '') || 'zip';
  const safeName = itemName.trim().replace(/[\\/:*?"<>|]+/g, '-') || `krown-design-${itemId}`;
  const fileName = safeName.toLowerCase().endsWith(`.${cleanExt.toLowerCase()}`)
    ? safeName
    : `${safeName}.${cleanExt}`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

  return {
    credits: hdrCredits !== null ? Number(hdrCredits) : undefined,
    charged: hdrCharged !== null ? Number(hdrCharged) : undefined,
    reason: hdrReason,
  };
}

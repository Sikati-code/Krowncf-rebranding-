// Browser side of checkout.
// Directly communicates with Bachs.io via https://krowncf.com/admin/web_api/bachsCheckout

import { resolveProduct, type Gateway, type ProductId } from '../data/pricing';
import { LIVE_API_BASE } from './liveApi';

export type CheckoutErrorCode =
  | 'network'
  | 'gateway_not_configured'
  | 'gateway_unreachable'
  | 'gateway_rejected'
  | 'bad_email'
  | 'currency_unavailable'
  | 'unknown';

export class CheckoutError extends Error {
  code: CheckoutErrorCode;
  constructor(code: CheckoutErrorCode, message?: string) {
    super(message || code);
    this.code = code;
  }
}

const KNOWN: CheckoutErrorCode[] = [
  'gateway_not_configured',
  'gateway_unreachable',
  'gateway_rejected',
  'bad_email',
  'currency_unavailable',
];

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new CheckoutError('network');
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string; message?: string }) | null;
  if (!res.ok || !data) {
    const code = data?.error as CheckoutErrorCode | undefined;
    throw new CheckoutError(
      code && KNOWN.includes(code) ? code : 'gateway_rejected',
      data?.message,
    );
  }
  return data;
}

const PENDING_KEY = 'krown-pending-payment';

export interface PendingPayment {
  reference: string;
  product: ProductId;
  gateway: Gateway;
  email: string;
  userId?: string;
  returnTo: string;
  startedAt: string;
}

export function getPendingPayment(): PendingPayment | null {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
  } catch {
    return null;
  }
}

export function clearPendingPayment() {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
}

function savePendingPayment(pending: PendingPayment) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // ignore
  }
}

/** Creates the Bachs.io payment on the live server and navigates directly to hosted checkout. */
export async function startCheckout(opts: {
  product: ProductId;
  gateway?: Gateway;
  email: string;
  userId?: string;
  locale: 'en' | 'fr';
  preferredCurrency?: 'XAF' | 'NGN' | 'USD';
}) {
  const product = resolveProduct(opts.product);
  if (!product) throw new CheckoutError('unknown');

  const currency = opts.preferredCurrency || (opts.locale === 'fr' && product.xaf ? 'XAF' : 'NGN');
  const amount = currency === 'XAF' && product.xaf ? product.xaf : product.ngn;
  const reference = `kcf_${opts.product}_${Date.now()}`;
  const returnUrl = `${window.location.origin}/payment/callback/bachs`;

  savePendingPayment({
    reference,
    product: opts.product,
    gateway: 'bachs',
    email: opts.email,
    userId: opts.userId,
    returnTo: window.location.pathname + window.location.hash,
    startedAt: new Date().toISOString(),
  });

  const data = await postJson<{ url: string; reference?: string; checkout_id?: string }>(
    `${LIVE_API_BASE}/bachsCheckout`,
    {
      action: 'initialize',
      amount,
      currency,
      email: opts.email,
      user_id: opts.userId || '',
      reference,
      product: opts.product,
      return_url: returnUrl,
    },
  );

  if (data?.url) {
    savePendingPayment({
      reference: data.checkout_id || data.reference || reference,
      product: opts.product,
      gateway: 'bachs',
      email: opts.email,
      userId: opts.userId,
      returnTo: window.location.pathname + window.location.hash,
      startedAt: new Date().toISOString(),
    });
    window.location.assign(data.url);
    return;
  }

  throw new CheckoutError('gateway_rejected');
}

export interface VerifyResult {
  status: 'success' | 'failed' | 'cancelled' | 'pending';
  reference: string;
  product: ProductId | null;
  kind: 'pack' | 'plan' | 'materials' | null;
  credits: number;
  serverBalance?: number;
  courseId: string | null;
}

/** Asks the live server to confirm the payment with Bachs.io and credit the MySQL ledger idempotently. */
export async function verifyPayment(_gateway: Gateway, params: Record<string, string>): Promise<VerifyResult> {
  const pending = getPendingPayment();
  const reference =
    params.checkout_id || params.session_id || params.reference || pending?.reference || '';

  if (!reference) {
    return {
      status: params.status === 'cancelled' ? 'cancelled' : 'failed',
      reference: '',
      product: null,
      kind: null,
      credits: 0,
      courseId: null,
    };
  }

  const phpVerify = await postJson<{
    status: VerifyResult['status'];
    reference?: string;
    product?: string | null;
    credits_granted?: number;
    balance?: number | null;
  }>(`${LIVE_API_BASE}/bachsCheckout`, {
    action: 'verify',
    session_id: reference,
    user_id: pending?.userId || '',
    email: pending?.email || '',
  });

  const resolvedId = (phpVerify.product || params.product || pending?.product || null) as ProductId | null;
  const product = resolvedId ? resolveProduct(resolvedId) : null;

  return {
    status: phpVerify.status,
    reference: phpVerify.reference || reference,
    product: product?.id ?? null,
    kind: product?.kind ?? null,
    credits:
      phpVerify.status === 'success'
        ? (typeof phpVerify.credits_granted === 'number' && phpVerify.credits_granted > 0
            ? phpVerify.credits_granted
            : (product?.credits ?? 0))
        : 0,
    serverBalance: typeof phpVerify.balance === 'number' ? phpVerify.balance : undefined,
    courseId: product?.courseId ?? null,
  };
}

/** Sole gateway supported is Bachs.io. */
export function preferredGateway(_lang: 'en' | 'fr'): Gateway {
  return 'bachs';
}

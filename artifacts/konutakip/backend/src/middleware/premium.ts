import { createHash } from "node:crypto";
import { GoogleAuth, OAuth2Client } from "google-auth-library";
import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";

const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/androidpublisher"] });
const productId = "konutakip_premium_aylik";
const packageName = "com.KonuTakip.app";
const activeStates = new Set([
  "SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED",
]);
const cache = new Map<string, { expiresAt: string; validUntil: number }>();

type PlaySubscription = {
  subscriptionState?: string;
  lineItems?: { productId?: string; expiryTime?: string }[];
};

function entitlementKey(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function verifyEntitlement(token: string): Promise<string | null> {
  const key = entitlementKey(token);
  const cached = cache.get(key);
  if (cached && cached.validUntil > Date.now()) return cached.expiresAt;
  cache.delete(key);

  try {
    const { data } = await auth.request<PlaySubscription>({
      url: `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`,
      timeout: 8000,
      retry: false,
    });
    if (!activeStates.has(data.subscriptionState ?? "")) return null;

    const expiry = Math.max(0, ...(data.lineItems ?? [])
      .filter((item) => item.productId === productId)
      .map((item) => Date.parse(item.expiryTime ?? ""))
      .filter(Number.isFinite));
    const now = Date.now();
    if (expiry <= now) return null;

    const expiresAt = new Date(expiry).toISOString();
    if (cache.size >= 2000) {
      const oldest = cache.keys().next();
      if (!oldest.done) cache.delete(oldest.value);
    }
    cache.set(key, { expiresAt, validUntil: Math.min(expiry, now + 60_000) });
    return expiresAt;
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status === 400 || status === 404 || status === 410) return null;
    throw new Error("Google Play abonelik doğrulamasına şu anda erişilemiyor.");
  }
}

export const billingStatus: RequestHandler = async (_request, response) => {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    response.json({ available: false });
    return;
  }
  try {
    const client = await auth.getClient();
    response.json({ available: !!client });
  } catch {
    response.json({ available: false });
  }
};

export const requirePremium: RequestHandler = async (request, response, next) => {
  const token = request.get("authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token || token.length > 4096) {
    response.status(401).json({ error: "Bu özellik için Google Play Premium aboneliği gerekiyor." });
    return;
  }

  try {
    const expiresAt = await verifyEntitlement(token);
    if (!expiresAt) {
      response.status(403).json({ error: "Etkin bir Premium aboneliği bulunamadı." });
      return;
    }
    response.locals.entitlement = { expiresAt, key: entitlementKey(token) };
    next();
  } catch {
    response.status(503).json({ error: "Abonelik şu anda doğrulanamıyor. Biraz sonra tekrar dene." });
  }
};

export const limitVerifiedAi = rateLimit({
  windowMs: 60_000,
  limit: 20,
  keyGenerator: (_request, response) => response.locals.entitlement.key,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Biraz bekleyip tekrar dene." },
});

export const verifyAdFree: RequestHandler = async (request, response) => {
  const token = request.get("authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token || token.length > 4096) {
    response.status(401).json({ isValid: false });
    return;
  }
  try {
    const { data } = await auth.request<{ purchaseState?: number }>({
      url: `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/products/konutakip_reklamsiz/tokens/${encodeURIComponent(token)}`,
      timeout: 8000,
      retry: false,
    });
    const isValid = data.purchaseState === 0;
    response.status(isValid ? 200 : 403).json({ isValid });
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    response.status(status === 404 || status === 410 ? 403 : 503).json({ isValid: false });
  }
};

const adFreeProduct = "konutakip_premium_reklam";
const adFreeBasePlan = "reklamsiz-aylik";
type AdFreePlaySubscription = {
  acknowledgementState?: string;
  startTime?: string;
  subscriptionState?: string;
  lineItems?: {
    productId?: string;
    expiryTime?: string;
    offerDetails?: { basePlanId?: string };
    autoRenewingPlan?: { autoRenewEnabled?: boolean };
  }[];
};
type AdFreeSubscription = { kind: "subscription"; expiresAt: string; state: string; autoRenewing: boolean; startedAt: string | null };

export function getAdFreeSubscription(data: AdFreePlaySubscription, now = Date.now()): AdFreeSubscription | null {
  const status = data.subscriptionState ?? "";
  if (!activeStates.has(status)) return null;
  const line = data.lineItems?.filter((item) => item.productId === adFreeProduct
    && item.offerDetails?.basePlanId === adFreeBasePlan && item.autoRenewingPlan && Date.parse(item.expiryTime ?? "") > now)
    .sort((a, b) => Date.parse(b.expiryTime!) - Date.parse(a.expiryTime!))[0];
  if (!line?.expiryTime) return null;
  return {
    kind: "subscription",
    expiresAt: new Date(line.expiryTime).toISOString(),
    state: status.replace("SUBSCRIPTION_STATE_", ""),
    startedAt: data.startTime ?? null,
    autoRenewing: line.autoRenewingPlan?.autoRenewEnabled === true,
  };
}

const adFreeCache = new Map<string, { entitlement: AdFreeSubscription | null; until: number; checkedAt: number }>();

const adFreeAcknowledgements = new Map<string, Promise<void>>();

export async function confirmAcknowledgement(
  state: string | undefined,
  acknowledge: () => Promise<void>,
  recheck: () => Promise<string | undefined>,
): Promise<void> {
  if (state === "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED") return;

  if (state !== "ACKNOWLEDGEMENT_STATE_PENDING") {
    throw new Error("Unknown Google Play acknowledgement state.");
  }

  try {
    await acknowledge();
  } catch {
    if (await recheck() !== "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED") {
      throw new Error("Google Play acknowledgement not confirmed.");
    }
  }
}

async function ensureAdFreeAcknowledged(token: string, state: string | undefined): Promise<void> {
  if (state === "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED") return;

  const key = entitlementKey(token);
  const existing = adFreeAcknowledgements.get(key);
  if (existing) return existing;

  const pending = confirmAcknowledgement(
    state,
    async () => {
      await auth.request({
        url: `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptions/${adFreeProduct}/tokens/${encodeURIComponent(token)}:acknowledge`,
        method: "POST",
        data: {},
        timeout: 8000,
        retry: false,
      });
    },
    async () => {
      try {
        const { data } = await auth.request<AdFreePlaySubscription>({
          url: `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`,
          timeout: 8000,
          retry: false,
        });
        if (!getAdFreeSubscription(data)) {
          throw new Error("Subscription is no longer valid.");
        }
        return data.acknowledgementState;
      } catch {
        throw new Error("Google Play acknowledgement could not be rechecked.");
      }
    },
  ).finally(() => adFreeAcknowledgements.delete(key));

  adFreeAcknowledgements.set(key, pending);
  return pending;
}

async function readAdFreeSubscription(token: string, force = false): Promise<AdFreeSubscription | null> {
  const key = entitlementKey(token);
  const cached = adFreeCache.get(key);
  const checkedAt = Date.now();
  if (!force && cached && cached.until > checkedAt) return cached.entitlement;
  let entitlement: AdFreeSubscription | null;
  try {
    const { data } = await auth.request<AdFreePlaySubscription>({
      url: `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`,
      timeout: 8000,
      retry: false,
    });
    entitlement = getAdFreeSubscription(data);

    if (entitlement) {
      await ensureAdFreeAcknowledged(token, data.acknowledgementState);
    }
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status !== 400 && status !== 404 && status !== 410) throw error;
    entitlement = null;
  }
  const latest = adFreeCache.get(key);
  if (latest && latest.checkedAt > checkedAt) return latest.entitlement;
  if (adFreeCache.size >= 2000 && !adFreeCache.has(key)) {
    const oldest = adFreeCache.keys().next().value;
    if (oldest) adFreeCache.delete(oldest);
  }
  const until = Math.min(checkedAt + 30_000, entitlement ? Date.parse(entitlement.expiresAt) : Infinity);
  adFreeCache.set(key, { entitlement, until, checkedAt });
  return entitlement;
}

export const verifyAdFreeSubscription: RequestHandler = async (request, response) => {
  const token = request.get("authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token || token.length > 4096) {
    response.status(401).json({ isValid: false });
    return;
  }
  try {
    const entitlement = await readAdFreeSubscription(token);
    response.set("Cache-Control", "no-store");
    response.status(entitlement ? 200 : 403).json(entitlement ?? { isValid: false });
  } catch {
    response.status(503).json({ isValid: false });
  }
};

const pubSubAuth = new OAuth2Client();
export const refreshAdFreeFromPlay: RequestHandler = async (request, response) => {
  const audience = process.env.GOOGLE_PLAY_RTDN_AUDIENCE;
  const serviceEmail = process.env.GOOGLE_PLAY_RTDN_SERVICE_EMAIL;
  if (!audience || !serviceEmail) {
    response.sendStatus(503);
    return;
  }
  try {
    const idToken = request.get("authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
    if (!idToken) { response.sendStatus(401); return; }
    const payload = (await pubSubAuth.verifyIdToken({ idToken, audience })).getPayload();
    if (payload?.email !== serviceEmail || !payload.email_verified) { response.sendStatus(403); return; }
  } catch {
    response.sendStatus(401);
    return;
  }
  let event: { packageName?: string; subscriptionNotification?: { subscriptionId?: string; purchaseToken?: string } };
  try {
    event = JSON.parse(Buffer.from(request.body.message.data, "base64").toString("utf8"));
  } catch {
    response.sendStatus(400);
    return;
  }
  const notification = event?.subscriptionNotification;
  const token = notification?.purchaseToken;
  if (event?.packageName === packageName && typeof token === "string" && token.length <= 4096
      && (!notification?.subscriptionId || notification.subscriptionId === adFreeProduct)) {
    try {
      await readAdFreeSubscription(token, true);
    } catch {
      response.sendStatus(503);
      return;
    }
  }
  response.sendStatus(204);
};

import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BLUEPRINT_CONSTRAINTS,
  buildDestinationUrlWithUtm,
  buildWhatsappUrl,
  ClickEventRecord,
  CreateLinkInput,
  detectClientTelemetry,
  hashLinkPin,
  inferDefaultTitleFromUrl,
  normalizeCustomDomain,
  PublicRedirect,
  sanitizeWhatsappPhone,
  TrackedLink,
  UpdateLinkInput,
  validateCreateLinkInput,
} from '../types/link';
import { db, handleFirestoreError, OperationType } from './config';

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

export async function ensureUserProfile(user: User): Promise<string> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  try {
    const existing = await getDoc(userRef);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 100);
    const email = (user.email || '').slice(0, 254);
    const photoURL = (user.photoURL || '').slice(0, 512);

    if (!existing.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        defaultCustomDomain: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return '';
    }

    const data = existing.data();
    const defaultCustomDomain = String(data.defaultCustomDomain ?? '');
    await setDoc(
      userRef,
      {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return defaultCustomDomain;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function saveUserDefaultDomain(uid: string, domain: string): Promise<string> {
  const normalized = normalizeCustomDomain(domain);
  if (normalized && !BLUEPRINT_CONSTRAINTS.CUSTOM_DOMAIN_REGEX.test(normalized)) {
    throw new Error('Enter a valid custom domain hostname (e.g., go.yourbrand.com).');
  }
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      defaultCustomDomain: normalized,
      updatedAt: serverTimestamp(),
    });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export function subscribeToUserLinks(
  uid: string,
  onData: (links: TrackedLink[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const linksPath = 'links';
  const q = query(collection(db, linksPath), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TrackedLink[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const rawAliases = Array.isArray(d.aliases) ? d.aliases : [];
        return {
          id: docSnap.id,
          shortCode: String(d.shortCode ?? docSnap.id),
          originalUrl: String(d.originalUrl ?? ''),
          title: String(d.title ?? docSnap.id),
          linkType: d.linkType === 'whatsapp' ? 'whatsapp' : 'standard',
          whatsappPhone: String(d.whatsappPhone ?? ''),
          whatsappMessage: String(d.whatsappMessage ?? ''),
          utmSource: String(d.utmSource ?? ''),
          utmMedium: String(d.utmMedium ?? ''),
          utmCampaign: String(d.utmCampaign ?? ''),
          expiresAtMs: typeof d.expiresAtMs === 'number' ? d.expiresAtMs : 0,
          pinCode: String(d.pinCode ?? ''),
          pinHash: String(d.pinHash ?? ''),
          customDomain: String(d.customDomain ?? ''),
          aliases: rawAliases
            .filter((a): a is string => typeof a === 'string')
            .slice(0, BLUEPRINT_CONSTRAINTS.MAX_ALIASES),
          status: d.status === 'paused' ? 'paused' : 'active',
          clicks: typeof d.clicks === 'number' ? d.clicks : 0,
          ownerId: String(d.ownerId ?? uid),
          createdAt: toDate(d.createdAt),
          updatedAt: toDate(d.updatedAt),
          lastClickedAt: toDate(d.lastClickedAt),
        };
      });

      items.sort((a, b) => {
        const aTime = a.createdAt ? a.createdAt.getTime() : Date.now();
        const bTime = b.createdAt ? b.createdAt.getTime() : Date.now();
        return bTime - aTime;
      });

      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, linksPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToUserClickEvents(
  uid: string,
  onData: (events: ClickEventRecord[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const eventsPath = 'clickEvents';
  const q = query(collection(db, eventsPath), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const events: ClickEventRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const device =
          d.device === 'Mobile' || d.device === 'Tablet' ? d.device : 'Desktop';
        return {
          id: docSnap.id,
          linkId: String(d.linkId ?? ''),
          ownerId: String(d.ownerId ?? uid),
          device,
          browser: String(d.browser ?? 'Other'),
          referrer: String(d.referrer ?? 'Direct'),
          city: String(d.city ?? 'Unknown City'),
          country: String(d.country ?? 'Unknown Region'),
          timezone: String(d.timezone ?? 'UTC'),
          clickedAt: toDate(d.clickedAt),
        };
      });

      events.sort((a, b) => {
        const aTime = a.clickedAt ? a.clickedAt.getTime() : Date.now();
        const bTime = b.clickedAt ? b.clickedAt.getTime() : Date.now();
        return bTime - aTime;
      });

      onData(events);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, eventsPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function checkShortCodeAvailability(shortCode: string): Promise<boolean> {
  const slug = shortCode.trim();
  if (
    slug.length < BLUEPRINT_CONSTRAINTS.SHORT_CODE_MIN ||
    slug.length > BLUEPRINT_CONSTRAINTS.SHORT_CODE_MAX ||
    !BLUEPRINT_CONSTRAINTS.SHORT_CODE_REGEX.test(slug)
  ) {
    return false;
  }

  const redirectPath = `redirects/${slug}`;
  try {
    const snap = await getDoc(doc(db, 'redirects', slug));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, redirectPath);
  }
}

export async function createShortLink(uid: string, input: CreateLinkInput): Promise<void> {
  const validationError = validateCreateLinkInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const slug = input.shortCode.trim();
  const utmSource = input.utmSource.trim().slice(0, BLUEPRINT_CONSTRAINTS.UTM_MAX);
  const utmMedium = input.utmMedium.trim().slice(0, BLUEPRINT_CONSTRAINTS.UTM_MAX);
  const utmCampaign = input.utmCampaign.trim().slice(0, BLUEPRINT_CONSTRAINTS.UTM_MAX);
  const whatsappPhone =
    input.linkType === 'whatsapp' ? sanitizeWhatsappPhone(input.whatsappPhone) : '';
  const whatsappMessage =
    input.linkType === 'whatsapp'
      ? input.whatsappMessage.trim().slice(0, BLUEPRINT_CONSTRAINTS.WHATSAPP_MSG_MAX)
      : '';

  const finalUrl =
    input.linkType === 'whatsapp'
      ? buildWhatsappUrl(whatsappPhone, whatsappMessage)
      : buildDestinationUrlWithUtm(input.originalUrl, utmSource, utmMedium, utmCampaign);

  const title = (
    input.title.trim() ||
    inferDefaultTitleFromUrl(finalUrl, input.linkType, whatsappPhone)
  ).slice(0, BLUEPRINT_CONSTRAINTS.TITLE_MAX);

  const expiresAtMs =
    typeof input.expiresAtMs === 'number' && input.expiresAtMs > 0
      ? Math.floor(input.expiresAtMs)
      : 0;
  const pinCode = input.pinCode.trim();
  const pinHash = pinCode ? await hashLinkPin(slug, pinCode) : '';
  const customDomain = normalizeCustomDomain(input.customDomain);
  const aliases = input.aliases
    .filter((a) => a && a !== slug)
    .slice(0, BLUEPRINT_CONSTRAINTS.MAX_ALIASES);

  const allSlugsToReserve = [slug, ...aliases];
  for (const candidate of allSlugsToReserve) {
    try {
      const existingRedirect = await getDoc(doc(db, 'redirects', candidate));
      if (existingRedirect.exists()) {
        throw new Error(`Slug "${candidate}" is already taken. Choose another slug.`);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('already taken')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.GET, `redirects/${candidate}`);
    }
  }

  const linkRef = doc(db, 'links', slug);
  const batch = writeBatch(db);

  batch.set(linkRef, {
    shortCode: slug,
    originalUrl: finalUrl,
    title,
    linkType: input.linkType,
    whatsappPhone,
    whatsappMessage,
    utmSource,
    utmMedium,
    utmCampaign,
    expiresAtMs,
    pinCode,
    pinHash,
    customDomain,
    aliases,
    status: 'active',
    clicks: 0,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const redirectSlug of allSlugsToReserve) {
    batch.set(doc(db, 'redirects', redirectSlug), {
      shortCode: redirectSlug,
      targetLinkId: slug,
      originalUrl: finalUrl,
      title,
      expiresAtMs,
      pinHash,
      customDomain,
      status: 'active',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `links/${slug}`);
  }
}

export async function updateShortLink(
  linkId: string,
  ownerId: string,
  input: UpdateLinkInput,
  previousAliases: string[] = []
): Promise<void> {
  const whatsappPhone =
    input.linkType === 'whatsapp' ? sanitizeWhatsappPhone(input.whatsappPhone) : '';
  const whatsappMessage =
    input.linkType === 'whatsapp'
      ? input.whatsappMessage.trim().slice(0, BLUEPRINT_CONSTRAINTS.WHATSAPP_MSG_MAX)
      : '';

  const url =
    input.linkType === 'whatsapp'
      ? buildWhatsappUrl(whatsappPhone, whatsappMessage)
      : input.originalUrl.trim().slice(0, BLUEPRINT_CONSTRAINTS.URL_MAX);

  if (
    url.length < BLUEPRINT_CONSTRAINTS.URL_MIN ||
    !BLUEPRINT_CONSTRAINTS.URL_REGEX.test(url)
  ) {
    throw new Error('Destination URL must start with http:// or https://.');
  }

  const pinCode = input.pinCode.trim();
  if (pinCode && !BLUEPRINT_CONSTRAINTS.PIN_REGEX.test(pinCode)) {
    throw new Error('PIN protection must be an exact 4-digit numeric code.');
  }

  const customDomain = normalizeCustomDomain(input.customDomain);
  if (customDomain && !BLUEPRINT_CONSTRAINTS.CUSTOM_DOMAIN_REGEX.test(customDomain)) {
    throw new Error('Enter a valid custom domain hostname (e.g., go.yourbrand.com).');
  }

  const title = (
    input.title.trim() || inferDefaultTitleFromUrl(url, input.linkType, whatsappPhone)
  ).slice(0, BLUEPRINT_CONSTRAINTS.TITLE_MAX);
  const utmSource = input.utmSource.trim().slice(0, BLUEPRINT_CONSTRAINTS.UTM_MAX);
  const utmMedium = input.utmMedium.trim().slice(0, BLUEPRINT_CONSTRAINTS.UTM_MAX);
  const utmCampaign = input.utmCampaign.trim().slice(0, BLUEPRINT_CONSTRAINTS.UTM_MAX);
  const expiresAtMs =
    typeof input.expiresAtMs === 'number' && input.expiresAtMs > 0
      ? Math.floor(input.expiresAtMs)
      : 0;
  const pinHash = pinCode ? await hashLinkPin(linkId, pinCode) : '';
  const nextAliases = input.aliases
    .filter((a) => a && a !== linkId)
    .slice(0, BLUEPRINT_CONSTRAINTS.MAX_ALIASES);

  const addedAliases = nextAliases.filter((a) => !previousAliases.includes(a));
  const keptAliases = nextAliases.filter((a) => previousAliases.includes(a));
  const removedAliases = previousAliases.filter((a) => !nextAliases.includes(a));

  for (const candidate of addedAliases) {
    try {
      const existingRedirect = await getDoc(doc(db, 'redirects', candidate));
      if (existingRedirect.exists()) {
        throw new Error(`Alias "${candidate}" is already taken.`);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('already taken')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.GET, `redirects/${candidate}`);
    }
  }

  const linkRef = doc(db, 'links', linkId);
  const redirectRef = doc(db, 'redirects', linkId);
  const batch = writeBatch(db);

  batch.update(linkRef, {
    originalUrl: url,
    title,
    linkType: input.linkType,
    whatsappPhone,
    whatsappMessage,
    utmSource,
    utmMedium,
    utmCampaign,
    expiresAtMs,
    pinCode,
    pinHash,
    customDomain,
    aliases: nextAliases,
    status: input.status,
    updatedAt: serverTimestamp(),
  });

  batch.update(redirectRef, {
    targetLinkId: linkId,
    originalUrl: url,
    title,
    expiresAtMs,
    pinHash,
    customDomain,
    status: input.status,
    updatedAt: serverTimestamp(),
  });

  for (const alias of keptAliases) {
    batch.update(doc(db, 'redirects', alias), {
      targetLinkId: linkId,
      originalUrl: url,
      title,
      expiresAtMs,
      pinHash,
      customDomain,
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  }

  for (const alias of addedAliases) {
    batch.set(doc(db, 'redirects', alias), {
      shortCode: alias,
      targetLinkId: linkId,
      originalUrl: url,
      title,
      expiresAtMs,
      pinHash,
      customDomain,
      status: input.status,
      ownerId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const alias of removedAliases) {
    batch.delete(doc(db, 'redirects', alias));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `links/${linkId}`);
  }
}

export async function deleteShortLink(
  linkId: string,
  aliases: string[],
  relatedEventIds: string[]
): Promise<void> {
  const linkRef = doc(db, 'links', linkId);
  const redirectRef = doc(db, 'redirects', linkId);

  const primaryBatch = writeBatch(db);
  primaryBatch.delete(linkRef);
  primaryBatch.delete(redirectRef);

  for (const alias of aliases) {
    if (alias && alias !== linkId) {
      primaryBatch.delete(doc(db, 'redirects', alias));
    }
  }

  const firstChunk = relatedEventIds.slice(0, 390);
  for (const eventId of firstChunk) {
    primaryBatch.delete(doc(db, 'clickEvents', eventId));
  }

  try {
    await primaryBatch.commit();

    for (let i = 390; i < relatedEventIds.length; i += 450) {
      const chunk = relatedEventIds.slice(i, i + 450);
      const extraBatch = writeBatch(db);
      for (const eventId of chunk) {
        extraBatch.delete(doc(db, 'clickEvents', eventId));
      }
      await extraBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `links/${linkId}`);
  }
}

export async function recordVerifiedClick(
  targetLinkId: string,
  ownerId: string
): Promise<void> {
  const telemetry = detectClientTelemetry();
  const eventRef = doc(collection(db, 'clickEvents'));
  const linkRef = doc(db, 'links', targetLinkId);

  const batch = writeBatch(db);
  batch.update(linkRef, {
    clicks: increment(1),
    lastClickedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(eventRef, {
    linkId: targetLinkId,
    ownerId,
    device: telemetry.device,
    browser: telemetry.browser,
    referrer: telemetry.referrer,
    city: telemetry.city,
    country: telemetry.country,
    timezone: telemetry.timezone,
    clickedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `links/${targetLinkId}`);
  }
}

export async function resolveAndTrackRedirect(
  shortCode: string,
  currentUser: User | null
): Promise<
  | { state: 'active'; redirect: PublicRedirect; tracked: boolean }
  | { state: 'paused'; redirect: PublicRedirect }
  | { state: 'expired'; redirect: PublicRedirect }
  | { state: 'pin_required'; redirect: PublicRedirect }
  | { state: 'not_found' }
> {
  const slug = shortCode.trim();
  if (
    slug.length < BLUEPRINT_CONSTRAINTS.SHORT_CODE_MIN ||
    slug.length > BLUEPRINT_CONSTRAINTS.SHORT_CODE_MAX ||
    !BLUEPRINT_CONSTRAINTS.SHORT_CODE_REGEX.test(slug)
  ) {
    return { state: 'not_found' };
  }

  const redirectPath = `redirects/${slug}`;
  let snap;
  try {
    snap = await getDoc(doc(db, 'redirects', slug));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, redirectPath);
  }

  if (!snap.exists()) {
    return { state: 'not_found' };
  }

  const data = snap.data();
  const redirect: PublicRedirect = {
    shortCode: String(data.shortCode ?? slug),
    targetLinkId: String(data.targetLinkId ?? data.shortCode ?? slug),
    originalUrl: String(data.originalUrl ?? ''),
    title: String(data.title ?? slug),
    expiresAtMs: typeof data.expiresAtMs === 'number' ? data.expiresAtMs : 0,
    pinHash: String(data.pinHash ?? ''),
    customDomain: String(data.customDomain ?? ''),
    status: data.status === 'paused' ? 'paused' : 'active',
    ownerId: String(data.ownerId ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };

  if (redirect.status === 'paused') {
    return { state: 'paused', redirect };
  }

  if (redirect.expiresAtMs > 0 && Date.now() > redirect.expiresAtMs) {
    return { state: 'expired', redirect };
  }

  if (redirect.pinHash) {
    return { state: 'pin_required', redirect };
  }

  let tracked = false;
  if (currentUser && currentUser.emailVerified && redirect.ownerId) {
    try {
      await recordVerifiedClick(redirect.targetLinkId, redirect.ownerId);
      tracked = true;
    } catch {
      tracked = false;
    }
  }

  return { state: 'active', redirect, tracked };
}

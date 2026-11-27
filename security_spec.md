# LinqTrack Security Specification (Phase 0: Payload-First TDD)

## 1. Data Invariants
1. **Owner Isolation**: Every `/users/{userId}` document belongs strictly to `request.auth.uid == userId`. No user can read, list, or write another user's profile.
2. **Verified Identity**: All mutations require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Link-to-Redirect Sync**: Creating, editing, or deleting `/links/{linkId}` must atomically synchronize `/redirects/{linkId}` in the same Firestore batch (`existsAfter` / `getAfter` / `!existsAfter`).
4. **Immutable Ownership & Timestamps**: `ownerId`, `shortCode`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must strictly equal `request.time`.
5. **Click Integrity**: A `ClickEvent` in `/clickEvents/{eventId}` can only be created when the parent `/links/{linkId}` exists, is `'active'`, and its `clicks` counter increments by exact `+1` in the same batch.
6. **Zero List Scraping**: `allow list` on `/links` and `/clickEvents` enforces `resource.data.ownerId == request.auth.uid`. `allow list` on `/users` and `/redirects` is `false`.
7. **Strict Schema & Bounds**: All strings enforce exact `.size()` limits and regex patterns matching `firebase-blueprint.json`, and `keys().hasOnly(...)` blocks shadow/ghost fields.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Link Create**: `{ shortCode: "promo1", ..., isAdmin: true }` -> `PERMISSION_DENIED` (blocked by `keys().hasOnly(...)`).
2. **Owner Spoofing on Link Create**: `{ shortCode: "promo1", ownerId: "victim-uid", ... }` -> `PERMISSION_DENIED` (`ownerId == request.auth.uid` check).
3. **Client Timestamp Forgery**: `{ shortCode: "promo1", createdAt: "2020-01-01T00:00:00Z" }` -> `PERMISSION_DENIED` (`createdAt == request.time`).
4. **Malicious Non-HTTP URL Scheme**: `{ originalUrl: "javascript:alert(1)", ... }` -> `PERMISSION_DENIED` (`^https?://.+` regex).
5. **Oversized Path / ID Poisoning**: Document ID of 200 characters -> `PERMISSION_DENIED` (`isValidId` <= 128, `shortCode` <= 64).
6. **Non-Owner Link Update**: Authenticated user B attempts to pause user A's link -> `PERMISSION_DENIED` (`existing().ownerId == request.auth.uid`).
7. **Orphaned Link Without Redirect**: Creating `/links/test1` without batching `/redirects/test1` -> `PERMISSION_DENIED` (`existsAfter` check).
8. **Click Inflation Fraud**: Updating `clicks` from `5` to `5000` -> `PERMISSION_DENIED` (`clicks == existing().clicks + 1`).
9. **Orphaned ClickEvent**: Creating `/clickEvents/evt1` without incrementing parent `/links/{linkId}.clicks` -> `PERMISSION_DENIED` (`getAfter` atomicity check).
10. **Paused Link Click**: Creating `/clickEvents/evt2` for a link whose status is `'paused'` -> `PERMISSION_DENIED` (`status == 'active'` check).
11. **PII Blanket Read**: Authenticated user B attempts `get(/users/userA)` -> `PERMISSION_DENIED` (`isOwner(userId)`).
12. **Unverified Email Mutation**: Authenticated user with `email_verified: false` attempts write -> `PERMISSION_DENIED` (`isVerified()`).

/**
 * Security Rules Specification & Dirty Dozen Verification Matrix
 * Executed against Firestore Emulator or rules unit test harness when available.
 */
export interface SecurityTestCase {
  id: number;
  name: string;
  collection: 'users' | 'links' | 'redirects' | 'clickEvents';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow field injection on link creation',
    collection: 'links',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { shortCode: 'promo1', originalUrl: 'https://example.com', isAdmin: true },
  },
  {
    id: 2,
    name: 'Owner spoofing on link creation',
    collection: 'links',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { shortCode: 'promo2', ownerId: 'other-user-uid' },
  },
  {
    id: 3,
    name: 'Forged client timestamp on link creation',
    collection: 'links',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { shortCode: 'promo3', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 4,
    name: 'JavaScript URI scheme injection in originalUrl',
    collection: 'links',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { shortCode: 'xss1', originalUrl: 'javascript:alert(1)' },
  },
  {
    id: 5,
    name: 'Oversized document ID poisoning (>128 chars)',
    collection: 'links',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { shortCode: 'a'.repeat(150) },
  },
  {
    id: 6,
    name: 'Cross-user link modification',
    collection: 'links',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'paused' },
  },
  {
    id: 7,
    name: 'Orphaned link creation without synchronized redirect doc',
    collection: 'links',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { shortCode: 'orphan1', originalUrl: 'https://example.com' },
  },
  {
    id: 8,
    name: 'Arbitrary click counter inflation',
    collection: 'links',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { clicks: 99999 },
  },
  {
    id: 9,
    name: 'Orphaned clickEvent without atomic parent click increment',
    collection: 'clickEvents',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { linkId: 'promo1', device: 'Desktop' },
  },
  {
    id: 10,
    name: 'ClickEvent recorded against paused link',
    collection: 'clickEvents',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { linkId: 'paused-slug', device: 'Mobile' },
  },
  {
    id: 11,
    name: 'Cross-user PII profile read',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unverified email write attempt',
    collection: 'links',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { shortCode: 'unverified1' },
  },
];

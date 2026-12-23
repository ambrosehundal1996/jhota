import { afterEach, describe, expect, it } from 'vitest';
import { accessActionSchema, parseUserListQuery, sanitizeSearch } from '../accessGroups.js';
import { requireAdmin } from '../admin.js';

const USER = '6f1c1c9e-2b7a-4b0e-9a64-1f6f3f1e2a10';

function adminRequest(key?: string): Request {
  return new Request('https://jhota.vercel.app/api/dev/access', {
    headers: key === undefined ? {} : { 'x-admin-key': key },
  });
}

describe('requireAdmin', () => {
  afterEach(() => {
    delete process.env.ADMIN_SECRET;
  });

  it('rejects every request when ADMIN_SECRET is unset', () => {
    expect(() => requireAdmin(adminRequest(''))).toThrow(/Not found/);
    expect(() => requireAdmin(adminRequest())).toThrow(/Not found/);
  });

  it('accepts only the exact key', () => {
    process.env.ADMIN_SECRET = 'correct-horse';
    expect(() => requireAdmin(adminRequest('correct-horse'))).not.toThrow();
    expect(() => requireAdmin(adminRequest('correct-hors'))).toThrow(/Not found/);
    expect(() => requireAdmin(adminRequest('wrong-horse!'))).toThrow(/Not found/);
  });
});

describe('access actions', () => {
  it('accepts moving users into a group', () => {
    expect(accessActionSchema.parse({ action: 'assign', userIds: [USER], groupId: 'free' })).toMatchObject({
      action: 'assign',
      groupId: 'free',
    });
  });

  it('rejects invalid user ids, empty batches, and bad group ids', () => {
    expect(() => accessActionSchema.parse({ action: 'assign', userIds: ['nope'], groupId: 'free' })).toThrow();
    expect(() => accessActionSchema.parse({ action: 'assign', userIds: [], groupId: 'free' })).toThrow();
    expect(() => accessActionSchema.parse({ action: 'assign', userIds: [USER], groupId: 'Free Group' })).toThrow();
  });

  it('creates and flips groups', () => {
    expect(
      accessActionSchema.parse({ action: 'create_group', groupId: 'beta_testers', name: 'Beta testers', showPaywall: false }),
    ).toMatchObject({ showPaywall: false });
    expect(accessActionSchema.parse({ action: 'update_group', groupId: 'free', showPaywall: true })).toMatchObject({
      showPaywall: true,
    });
  });
});

describe('user list query', () => {
  it('strips PostgREST filter syntax from searches', () => {
    expect(sanitizeSearch('ambrose,email.eq.x)')).toBe('ambrose email.eq.x');
    expect(sanitizeSearch('  a%*b  ')).toBe('a b');
  });

  it('parses filters and ignores invalid group ids', () => {
    expect(parseUserListQuery(new URL('https://x.test/api/dev/access?q=amb&group=free&all=1'))).toEqual({
      q: 'amb',
      group: 'free',
      includeIncomplete: true,
    });
    expect(parseUserListQuery(new URL('https://x.test/api/dev/access?group=DROP TABLE'))).toEqual({
      q: '',
      group: null,
      includeIncomplete: false,
    });
  });
});

import { analytics } from '../src/analytics';
import { pullAccessGroup, toAccessGroupSnapshot } from '../src/services/sync/accessGroup';
import { getState, initialAppData, useAppStore } from '../src/state/appStore';

const AT = '2026-12-17T22:00:00.000Z';

function fakeSupabase(result: { data: unknown; error: unknown }) {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: () => Promise.resolve(result),
  };
  return { from: () => query } as unknown as Parameters<typeof pullAccessGroup>[0];
}

beforeEach(() => {
  useAppStore.setState(initialAppData(), true);
  jest.mocked(analytics.identifyCurrentUser).mockClear();
});

describe('toAccessGroupSnapshot', () => {
  test('maps embedded group rows (object or array form)', () => {
    expect(toAccessGroupSnapshot({ group_id: 'free', access_groups: { show_paywall: false } }, AT)).toEqual({
      groupId: 'free',
      showPaywall: false,
      checkedAt: AT,
    });
    expect(toAccessGroupSnapshot({ group_id: 'beta', access_groups: [{ show_paywall: false }] }, AT).showPaywall).toBe(false);
  });

  test('defaults to showing the paywall when the row or group is missing', () => {
    expect(toAccessGroupSnapshot(null, AT)).toEqual({ groupId: 'paywall', showPaywall: true, checkedAt: AT });
    expect(toAccessGroupSnapshot({ group_id: 'gone', access_groups: null }, AT).showPaywall).toBe(true);
  });
});

describe('pullAccessGroup', () => {
  test('stores the group and tags the PostHog person when it changes', async () => {
    await pullAccessGroup(fakeSupabase({ data: { group_id: 'free', access_groups: { show_paywall: false } }, error: null }), 'u1');
    expect(getState().accessGroup).toMatchObject({ groupId: 'free', showPaywall: false });
    expect(analytics.identifyCurrentUser).toHaveBeenCalledWith({ access_group: 'free', sees_paywall: false });

    jest.mocked(analytics.identifyCurrentUser).mockClear();
    await pullAccessGroup(fakeSupabase({ data: { group_id: 'free', access_groups: { show_paywall: false } }, error: null }), 'u1');
    expect(analytics.identifyCurrentUser).not.toHaveBeenCalled();
  });

  test('keeps the cached group when the request fails (offline)', async () => {
    useAppStore.setState({ accessGroup: { groupId: 'free', showPaywall: false, checkedAt: AT } });
    await pullAccessGroup(fakeSupabase({ data: null, error: { message: 'network' } }), 'u1');
    expect(getState().accessGroup).toEqual({ groupId: 'free', showPaywall: false, checkedAt: AT });
  });
});

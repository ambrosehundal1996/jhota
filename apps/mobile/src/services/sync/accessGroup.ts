import type { SupabaseClient } from '@supabase/supabase-js';
import { analytics } from '../../analytics';
import { getState, setState } from '../../state/appStore';
import type { AccessGroupSnapshot } from '../../types/models';
import { nowIso } from '../../utils/id';

type EmbeddedGroup = { show_paywall: boolean } | { show_paywall: boolean }[] | null;
type AccessRow = { group_id: string; access_groups: EmbeddedGroup } | null;

/** A missing row means the default group: the paywall is shown. */
export function toAccessGroupSnapshot(row: AccessRow, checkedAt = nowIso()): AccessGroupSnapshot {
  if (!row) return { groupId: 'paywall', showPaywall: true, checkedAt };
  const group = Array.isArray(row.access_groups) ? row.access_groups[0] : row.access_groups;
  return { groupId: row.group_id, showPaywall: group?.show_paywall !== false, checkedAt };
}

/** Refreshes the cached group. On errors the last known group is kept so offline users are unaffected. */
export async function pullAccessGroup(supabase: SupabaseClient, userId: string): Promise<void> {
  const { data, error } = await supabase
    .from('user_access_groups')
    .select('group_id, access_groups(show_paywall)')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return;
  const next = toAccessGroupSnapshot(data as AccessRow);
  const previous = getState().accessGroup;
  setState({ accessGroup: next });
  if (previous?.groupId !== next.groupId || previous?.showPaywall !== next.showPaywall) {
    analytics.identifyCurrentUser({ access_group: next.groupId, sees_paywall: next.showPaywall });
  }
}

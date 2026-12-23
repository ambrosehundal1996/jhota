import { z } from 'zod';
import { HttpError } from './env.js';
import { supabaseAdmin } from './supabaseAdmin.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const groupId = z.string().regex(/^[a-z0-9_]{2,40}$/, 'Group ids use lowercase letters, numbers, and underscores.');

export const accessActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('assign'),
    userIds: z.array(z.string().regex(UUID)).min(1).max(200),
    groupId,
    note: z.string().trim().max(200).optional(),
  }),
  z.object({
    action: z.literal('update_group'),
    groupId,
    name: z.string().trim().min(1).max(60).optional(),
    showPaywall: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('create_group'),
    groupId,
    name: z.string().trim().min(1).max(60),
    showPaywall: z.boolean(),
  }),
]);

export type AccessAction = z.infer<typeof accessActionSchema>;

export interface UserListQuery {
  q: string;
  group: string | null;
  includeIncomplete: boolean;
}

export function parseUserListQuery(url: URL): UserListQuery {
  const group = url.searchParams.get('group')?.trim() ?? '';
  return {
    q: sanitizeSearch(url.searchParams.get('q') ?? ''),
    group: groupId.safeParse(group).success ? group : null,
    includeIncomplete: url.searchParams.get('all') === '1',
  };
}

/** Strips characters that carry meaning inside a PostgREST `or=(...)` filter. */
export function sanitizeSearch(raw: string): string {
  return raw.replace(/[,()*%\\:"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

const USER_LIMIT = 300;

export async function listAccess(query: UserListQuery) {
  const db = supabaseAdmin();
  const { data: groups, error: groupError } = await db
    .from('access_groups')
    .select('id, name, show_paywall, created_at')
    .order('created_at', { ascending: true });
  if (groupError) throw new HttpError(500, 'db_error', 'Could not load groups.');

  const counts = await Promise.all(
    (groups ?? []).map(async group => {
      const { count } = await db
        .from('admin_user_access')
        .select('user_id', { count: 'exact', head: true })
        .eq('group_id', group.id)
        .eq('onboarding_complete', true);
      return { ...group, member_count: count ?? 0 };
    }),
  );

  let users = db
    .from('admin_user_access')
    .select('*')
    .order('signed_up_at', { ascending: false })
    .limit(USER_LIMIT);
  if (!query.includeIncomplete) users = users.eq('onboarding_complete', true);
  if (query.group) users = users.eq('group_id', query.group);
  if (query.q) {
    users = UUID.test(query.q)
      ? users.eq('user_id', query.q)
      : users.or(`display_name.ilike.*${query.q}*,email.ilike.*${query.q}*`);
  }
  const { data: rows, error: userError } = await users;
  if (userError) throw new HttpError(500, 'db_error', 'Could not load users.');

  return { groups: counts, users: rows ?? [], limit: USER_LIMIT };
}

export async function applyAccessAction(action: AccessAction): Promise<{ updated: number }> {
  const db = supabaseAdmin();
  if (action.action === 'create_group') {
    const { error } = await db
      .from('access_groups')
      .insert({ id: action.groupId, name: action.name, show_paywall: action.showPaywall });
    if (error?.code === '23505') throw new HttpError(409, 'group_exists', 'A group with that id already exists.');
    if (error) throw new HttpError(500, 'db_error', 'Could not create the group.');
    return { updated: 1 };
  }

  if (action.action === 'update_group') {
    const patch: Record<string, unknown> = {};
    if (action.name !== undefined) patch.name = action.name;
    if (action.showPaywall !== undefined) patch.show_paywall = action.showPaywall;
    if (!Object.keys(patch).length) return { updated: 0 };
    const { data, error } = await db.from('access_groups').update(patch).eq('id', action.groupId).select('id');
    if (error) throw new HttpError(500, 'db_error', 'Could not update the group.');
    if (!data?.length) throw new HttpError(404, 'group_missing', 'That group no longer exists.');
    return { updated: 1 };
  }

  const rows = action.userIds.map(userId => ({
    user_id: userId,
    group_id: action.groupId,
    ...(action.note !== undefined ? { note: action.note || null } : {}),
  }));
  const { error } = await db.from('user_access_groups').upsert(rows, { onConflict: 'user_id' });
  if (error?.code === '23503') throw new HttpError(400, 'unknown_target', 'That group or user does not exist.');
  if (error) throw new HttpError(500, 'db_error', 'Could not move those users.');
  return { updated: rows.length };
}

/** True when the user's group hides the paywall. Lookup failures fall back to normal billing rules. */
export async function hasFreeAccess(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin()
    .from('user_access_groups')
    .select('access_groups(show_paywall)')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return false;
  const embedded = (data as { access_groups: { show_paywall: boolean } | { show_paywall: boolean }[] | null })
    .access_groups;
  const group = Array.isArray(embedded) ? embedded[0] : embedded;
  return group?.show_paywall === false;
}

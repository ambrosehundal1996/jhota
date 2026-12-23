// Admin access-group API.
import { accessActionSchema, applyAccessAction, listAccess, parseUserListQuery } from '../../lib/accessGroups.js';
import { requireAdmin } from '../../lib/admin.js';
import { handle, json, readJson } from '../../lib/http.js';
import { rateLimit } from '../../lib/rateLimit.js';

function clientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
}

export const GET = handle(async request => {
  rateLimit(`admin-access:${clientIp(request)}`, 60, 60_000);
  requireAdmin(request);
  return json(await listAccess(parseUserListQuery(new URL(request.url))));
});

export const POST = handle(async request => {
  rateLimit(`admin-access:${clientIp(request)}`, 60, 60_000);
  requireAdmin(request);
  const action = accessActionSchema.parse(await readJson(request));
  return json(await applyAccessAction(action));
});

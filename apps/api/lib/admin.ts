import { timingSafeEqual } from 'node:crypto';
import { HttpError } from './env.js';

/** Admin pages require ADMIN_SECRET everywhere, including local `vercel dev`. Unknown callers get a 404. */
export function requireAdmin(request: Request): void {
  const secret = process.env.ADMIN_SECRET ?? '';
  const provided = request.headers.get('x-admin-key') ?? '';
  const expected = Buffer.from(secret);
  const actual = Buffer.from(provided);
  if (!secret || expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new HttpError(404, 'not_found', 'Not found.');
  }
}

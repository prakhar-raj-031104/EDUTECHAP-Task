// Staff sessions. After login the browser holds a cookie with the user's details and a
// signature made with SESSION_SECRET, so it cannot be forged or edited. Scripts on the
// page cannot read it (httpOnly) and other sites cannot send it with a POST (sameSite).
import crypto from 'node:crypto';
import { UserError } from './errors.js';

const SECRET = process.env.SESSION_SECRET;
if (!SECRET || SECRET.length < 32) throw new Error('SESSION_SECRET must be set to at least 32 random characters');

const COOKIE = 'session';
const LIFETIME_MS = 12 * 60 * 60 * 1000;
const sign = (payload) => crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');

export function startSession(res, { username, name, role, subject }) {
  const user = { username, name, role, subject, expires: Date.now() + LIFETIME_MS };
  const payload = Buffer.from(JSON.stringify(user)).toString('base64url');
  res.cookie(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: LIFETIME_MS,
  });
}

export const endSession = (res) => res.clearCookie(COOKIE);

function readSession(req) {
  const cookie = req.headers.cookie?.split('; ').find((c) => c.startsWith(`${COOKIE}=`));
  const [payload, signature] = cookie?.slice(COOKIE.length + 1).split('.') ?? [];
  if (!payload || !signature) return null;
  const expected = sign(payload);
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  const user = JSON.parse(Buffer.from(payload, 'base64url'));
  return user.expires > Date.now() ? user : null;
}

export function requireUser(req, res, next) {
  req.user = readSession(req);
  next(req.user ? undefined : new UserError('Please log in.', 401));
}

// The owner may change everything. A teacher may change only their own subject.
export function mustBeOwner(user) {
  if (user.role !== 'owner') throw new UserError('Only the owner can do this.', 403);
}
export function mustTeach(user, subject) {
  if (user.role !== 'owner' && user.subject !== subject) throw new UserError(`You can only change ${user.subject} marks.`, 403);
}

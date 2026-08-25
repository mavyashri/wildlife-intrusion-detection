import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { config } from './config.js';
import { ApiError } from './errors.js';

const secret = new TextEncoder().encode(config.DEV_JWT_SECRET);
const jwks = config.SUPABASE_URL
  ? createRemoteJWKSet(new URL(`${config.SUPABASE_URL}/auth/v1/.well-known/jwks.json`))
  : null;

export async function authenticate(req, _res, next) {
  try {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token) throw new ApiError(401, 'Bearer token required');
    const options = config.AUTH_MODE === 'supabase' ? { audience: config.SUPABASE_JWT_AUDIENCE } : {};
    const verified = await jwtVerify(token, config.AUTH_MODE === 'supabase' ? jwks : secret, options);
    req.user = { id: verified.payload.sub, email: verified.payload.email, role: verified.payload.app_metadata?.role || verified.payload.role || 'user' };
    next();
  } catch (error) {
    next(error instanceof ApiError ? error : new ApiError(401, 'Invalid or expired token'));
  }
}

export function requireRole(...roles) {
  return (req, _res, next) => roles.includes(req.user.role) ? next() : next(new ApiError(403, 'Insufficient permission'));
}

export async function createDevelopmentToken({ id, email, role = 'user' }) {
  return new SignJWT({ email, role }).setProtectedHeader({ alg: 'HS256' }).setSubject(id).setIssuedAt().setExpirationTime('7d').sign(secret);
}


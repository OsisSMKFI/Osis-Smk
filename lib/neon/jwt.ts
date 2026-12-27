import 'server-only';

import { createSign, createPublicKey } from 'node:crypto';

function base64url(value: string | Buffer) {
  return Buffer.from(value).toString('base64url');
}

export function neonJwtPublicJwks() {
  const pem = process.env.NEON_JWT_PUBLIC_KEY?.replace(/\\n/g, '\n');
  const kid = process.env.NEON_JWT_KID;
  if (!pem || !kid) throw new Error('Set NEON_JWT_PUBLIC_KEY and NEON_JWT_KID.');
  const jwk = createPublicKey(pem).export({ format: 'jwk' });
  return { keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig', key_ops: ['verify'] }] };
}

export function createNeonJwt(subject: string | null, role: 'anon' | 'authenticated' | 'service_role') {
  const pem = process.env.NEON_JWT_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const kid = process.env.NEON_JWT_KID;
  if (!pem || !kid) throw new Error('Set NEON_JWT_PRIVATE_KEY and NEON_JWT_KID.');

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const payload = base64url(JSON.stringify({
    role,
    ...(subject ? { sub: subject } : {}),
    iat: now,
    exp: now + 300,
  }));
  const input = `${header}.${payload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(input);
  signer.end();
  return `${input}.${signer.sign(pem).toString('base64url')}`;
}

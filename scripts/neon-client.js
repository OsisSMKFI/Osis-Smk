import { createSign } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

function token() {
  const pem = process.env.NEON_JWT_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const kid = process.env.NEON_JWT_KID;
  if (!pem || !kid) throw new Error('NEON_JWT_PRIVATE_KEY and NEON_JWT_KID are required.');
  const b64 = (value) => Buffer.from(value).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const input = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }))}.${b64(JSON.stringify({ role: 'service_role', iat: now, exp: now + 300 }))}`;
  const signer = createSign('RSA-SHA256');
  signer.update(input);
  signer.end();
  return `${input}.${signer.sign(pem).toString('base64url')}`;
}

export function createNeonClient() {
  const url = process.env.NEON_DATA_API_URL || process.env.NEXT_PUBLIC_NEON_DATA_API_URL;
  if (!url) throw new Error('NEON_DATA_API_URL is required.');
  return createClient(url, 'neon-data-api', {
    auth: { persistSession: false, autoRefreshToken: false },
    accessToken: async () => token(),
  });
}

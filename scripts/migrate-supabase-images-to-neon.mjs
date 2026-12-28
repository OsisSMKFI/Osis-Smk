import dotenv from 'dotenv';
import { createSign } from 'node:crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

dotenv.config({ path: '.env.local' });

const CUTOFF = '2026-11-01T00:00:00Z';
const dataApi = process.env.NEXT_PUBLIC_NEON_DATA_API_URL;
const sourceBase = process.env.SUPABASE_STORAGE_MIGRATION_URL || 'https://vyorjqbrugjjeioayscg.supabase.co';
const dryRun = process.argv.includes('--dry-run');
const publicBuckets = new Set(['gallery', 'backgrounds']);
const migrationTargets = [
  { table: 'members', date: 'updated_at', fields: ['photo_url'], bucket: 'gallery' },
  { table: 'events', date: 'updated_at', fields: ['image_url', 'poster_url'], bucket: 'gallery' },
  { table: 'gallery', date: 'updated_at', fields: ['image_url', 'thumbnail_url'], bucket: 'gallery' },
  { table: 'posts', date: 'updated_at', fields: ['featured_image'], bucket: 'gallery' },
  { table: 'announcements', date: 'updated_at', fields: ['image_url'], bucket: 'gallery' },
];

function b64url(value) { return Buffer.from(value).toString('base64url'); }
function serviceJwt() {
  const pem = process.env.NEON_JWT_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const kid = process.env.NEON_JWT_KID;
  if (!dataApi || !pem || !kid) throw new Error('Missing Neon Data API URL/JWT values in .env.local.');
  const now = Math.floor(Date.now() / 1000);
  const first = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const second = b64url(JSON.stringify({ role: 'service_role', iat: now, exp: now + 300 }));
  const input = `${first}.${second}`;
  const signer = createSign('RSA-SHA256');
  signer.update(input); signer.end();
  return `${input}.${signer.sign(pem).toString('base64url')}`;
}

const token = serviceJwt();
async function dbRequest(table, query, init = {}) {
  const response = await fetch(`${dataApi}/${table}?${query}`, {
    ...init,
    headers: {
      apikey: 'neon-data-api',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  if (!response.ok) throw new Error(`${table}: Data API returned ${response.status}`);
  return response.status === 204 ? null : response.json();
}

function sourceFetchUrl(raw, defaultBucket) {
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const match = url.pathname.match(/\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+)$/);
      if (match && url.hostname.endsWith('.supabase.co')) {
        const [, bucket, key] = match;
        return `${url.origin}/storage/v1/object/public/${bucket}/${key}`;
      }
      return raw;
    } catch { return raw; }
  }
  const parts = raw.replace(/^\/+/, '').split('/');
  const known = new Set(['gallery', 'media', 'user-photos', 'biometric-data', 'backgrounds', 'videos', 'attachments']);
  const bucket = known.has(parts[0]) ? parts.shift() : defaultBucket;
  if (!sourceBase) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL in .env.local.');
  return `${sourceBase.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/${parts.join('/')}`;
}

function extFrom(raw, contentType) {
  try {
    const suffix = new URL(raw).pathname.match(/\.([a-z0-9]{1,8})$/i)?.[1];
    if (suffix) return `.${suffix.toLowerCase()}`;
  } catch {}
  const byType = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif', 'video/mp4': '.mp4', 'video/webm': '.webm' };
  return byType[contentType?.split(';')[0]?.toLowerCase()] || '.bin';
}

function neonUrl(bucket, key) {
  if (!publicBuckets.has(bucket)) return `neon://${bucket}/${key}`;
  const endpoint = (process.env.AWS_ENDPOINT_URL_S3 || 'https://br-lingering-block-brc28dy8.storage.c-6.ap-southeast-1.aws.neon.tech').replace(/\/$/, '');
  return `${endpoint}/${encodeURIComponent(bucket)}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

if (!dryRun && (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY || !process.env.AWS_ENDPOINT_URL_S3 || !process.env.AWS_REGION)) {
  throw new Error('Missing Neon Object Storage AWS_* values.');
}
const s3 = dryRun ? null : new S3Client({
  endpoint: process.env.AWS_ENDPOINT_URL_S3,
  region: process.env.AWS_REGION,
  forcePathStyle: true,
  credentials: { accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY },
});

const summary = { cutoff: CUTOFF, dryRun, examined: 0, migrated: 0, alreadyNeon: 0, skipped: 0, errors: 0 };
const cache = new Map();
for (const target of migrationTargets) {
  const select = ['id', target.date, ...target.fields].join(',');
  const query = new URLSearchParams({ select, [target.date]: `gte.${CUTOFF}` });
  let rows;
  try { rows = await dbRequest(target.table, query); }
  catch (error) { console.error(`QUERY_ERROR table=${target.table} message=${error.message}`); summary.errors++; continue; }

  for (const row of rows || []) {
    for (const field of target.fields) {
      const oldUrl = row[field];
      if (typeof oldUrl !== 'string' || !oldUrl.trim()) continue;
      summary.examined++;
      if (oldUrl.startsWith('neon://') || oldUrl.includes('.storage.') && oldUrl.includes('.neon.tech/')) { summary.alreadyNeon++; continue; }
      if (/^data:/i.test(oldUrl)) { summary.skipped++; continue; }

      try {
        let newUrl = cache.get(oldUrl);
        if (!newUrl) {
          const from = sourceFetchUrl(oldUrl, target.table === 'members' ? 'gallery' : target.bucket);
          const response = await fetch(from, { redirect: 'follow' });
          if (!response.ok) throw new Error(`Source file returned ${response.status}`);
          const type = response.headers.get('content-type') || 'application/octet-stream';
          const extension = extFrom(from, type);
          const id = String(row.id).replace(/[^a-zA-Z0-9_-]/g, '_');
          const key = `migrated/after-2026-10/${target.table}/${id}/${field}${extension}`;
          const bytes = Buffer.from(await response.arrayBuffer());
          if (!dryRun) {
            await s3.send(new PutObjectCommand({ Bucket: target.bucket, Key: key, Body: bytes, ContentType: type, CacheControl: publicBuckets.has(target.bucket) ? 'public, max-age=86400' : 'private, no-store' }));
          }
          newUrl = neonUrl(target.bucket, key);
          cache.set(oldUrl, newUrl);
        }
        if (!dryRun) {
          const filter = new URLSearchParams({ id: `eq.${row.id}` });
          await dbRequest(target.table, filter, { method: 'PATCH', body: JSON.stringify({ [field]: newUrl },) });
        }
        summary.migrated++;
      } catch (error) {
        summary.errors++;
        console.error(`FILE_ERROR table=${target.table} field=${field} id=${row.id} message=${error.message} cause=${error.cause?.code || error.cause?.message || 'none'}`);
      }
    }
  }
}
console.log(JSON.stringify(summary));
if (summary.errors) process.exitCode = 1;

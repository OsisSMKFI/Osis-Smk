/** Compatibility facade: the old module name remains while files live in Neon Object Storage. */
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface UploadResult {
  url: string;
  pathname: string;
  contentType: string;
  contentDisposition: string;
}

export interface BlobFile {
  url: string;
  pathname: string;
  size: number;
  uploadedAt: Date;
  contentType?: string;
}

export interface NeonUploadOptions {
  access?: 'public';
  contentType?: string;
  addRandomSuffix?: boolean;
  cacheControlMaxAge?: number;
  bucket?: string;
}

const DEFAULT_BUCKET = process.env.NEON_STORAGE_BUCKET || 'gallery';
const PUBLIC_BUCKETS = new Set(['gallery', 'backgrounds']);

function client(): S3Client {
  const { AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION } = process.env;
  if (!AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY || !AWS_ENDPOINT_URL_S3 || !AWS_REGION) {
    throw new Error('Neon Object Storage belum terkonfigurasi. Periksa AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, dan AWS_REGION.');
  }
  return new S3Client({
    endpoint: AWS_ENDPOINT_URL_S3,
    region: AWS_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: AWS_ACCESS_KEY_ID, secretAccessKey: AWS_SECRET_ACCESS_KEY },
  });
}

function cleanKey(value: string): string {
  const key = value.replace(/^\/+/, '').split('/').filter((part) => part && part !== '.' && part !== '..').join('/');
  if (!key) throw new Error('Object key tidak valid.');
  return key;
}

export function storageUrl(bucket: string, key: string): string {
  const safeKey = cleanKey(key);
  if (!PUBLIC_BUCKETS.has(bucket)) return `neon://${bucket}/${safeKey}`;
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  if (!endpoint) throw new Error('AWS_ENDPOINT_URL_S3 belum terkonfigurasi.');
  return `${endpoint.replace(/\/$/, '')}/${encodeURIComponent(bucket)}/${safeKey.split('/').map(encodeURIComponent).join('/')}`;
}

export function parseNeonStorageUrl(value: string): { bucket: string; key: string } | null {
  if (!value.startsWith('neon://')) return null;
  const [, bucket, ...parts] = value.slice('neon://'.length).split('/');
  if (!bucket || !parts.length) return null;
  return { bucket, key: decodeURIComponent(parts.join('/')) };
}

export async function getSignedStorageUrl(bucket: string, key: string, expiresIn = 3600): Promise<string> {
  return getSignedUrl(client(), new GetObjectCommand({ Bucket: bucket, Key: cleanKey(key) }), { expiresIn });
}

export async function presignStorageUpload(bucket: string, key: string, contentType: string, expiresIn = 600): Promise<string> {
  return getSignedUrl(client(), new PutObjectCommand({ Bucket: bucket, Key: cleanKey(key), ContentType: contentType }), { expiresIn });
}

export async function uploadFile(
  filename: string,
  data: Buffer | Blob | ArrayBuffer | string | ReadableStream,
  options?: NeonUploadOptions,
): Promise<UploadResult> {
  const key = cleanKey(filename);
  const lowerKey = key.toLowerCase();
  const inferredBucket = lowerKey.startsWith('attendance/') || lowerKey.includes('/attendance/') || lowerKey.startsWith('enrollment/') || lowerKey.includes('/enrollment/')
    ? 'attendance'
    : lowerKey.includes('/users/profiles/') || lowerKey.includes('/users/avatars/')
      ? 'avatars'
      : DEFAULT_BUCKET;
  const bucket = options?.bucket || inferredBucket;
  let body: Buffer | Uint8Array | string | ReadableStream;
  if (data instanceof Blob) body = Buffer.from(await data.arrayBuffer());
  else if (data instanceof ArrayBuffer) body = Buffer.from(data);
  else body = data as Buffer | Uint8Array | string | ReadableStream;
  const contentType = options?.contentType || 'application/octet-stream';
  await client().send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: options?.cacheControlMaxAge ? `public, max-age=${options.cacheControlMaxAge}` : 'public, max-age=86400',
  }));
  return {
    url: storageUrl(bucket, key),
    pathname: key,
    contentType,
    contentDisposition: 'inline',
  };
}

export async function uploadImage(filename: string, data: Buffer | Blob | ArrayBuffer, options?: { folder?: string; contentType?: string; bucket?: string }) {
  const key = `${options?.folder || 'images'}/${filename}`;
  return uploadFile(key, data, { bucket: options?.bucket, contentType: options?.contentType || 'image/jpeg' });
}

export async function uploadDocument(filename: string, data: Buffer | Blob | ArrayBuffer, contentType = 'application/pdf') {
  return uploadFile(`documents/${filename}`, data, { contentType });
}

export async function uploadVideo(filename: string, data: Buffer | Blob | ArrayBuffer | ReadableStream, contentType = 'video/mp4') {
  return uploadFile(`videos/${filename}`, data, { contentType, cacheControlMaxAge: 31536000 });
}

function fromUrl(url: string, fallbackBucket = DEFAULT_BUCKET): { bucket: string; key: string } {
  const neon = parseNeonStorageUrl(url);
  if (neon) return neon;
  try {
    const parsed = new URL(url);
    const endpoint = process.env.AWS_ENDPOINT_URL_S3?.replace(/\/$/, '');
    if (endpoint && parsed.origin === new URL(endpoint).origin) {
      const parts = parsed.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      const bucket = parts.shift();
      if (bucket && parts.length) return { bucket, key: parts.join('/') };
    }
  } catch {}
  return { bucket: fallbackBucket, key: cleanKey(url) };
}

export async function deleteFile(url: string): Promise<void> {
  const { bucket, key } = fromUrl(url);
  await client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function deleteFiles(urls: string[]): Promise<void> {
  await Promise.all(urls.map(deleteFile));
}

export async function listFiles(options?: { prefix?: string; limit?: number; cursor?: string; bucket?: string }) {
  const bucket = options?.bucket || DEFAULT_BUCKET;
  const result = await client().send(new ListObjectsV2Command({
    Bucket: bucket,
    Prefix: options?.prefix,
    MaxKeys: Math.min(options?.limit || 1000, 1000),
    ContinuationToken: options?.cursor,
  }));
  const blobs: BlobFile[] = (result.Contents || []).map((object) => ({
    url: storageUrl(bucket, object.Key || ''),
    pathname: object.Key || '',
    size: object.Size || 0,
    uploadedAt: object.LastModified || new Date(0),
  }));
  return { blobs, cursor: result.NextContinuationToken, hasMore: !!result.IsTruncated };
}

export async function getFileInfo(url: string): Promise<BlobFile | null> {
  try {
    const { bucket, key } = fromUrl(url);
    const info = await client().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { url: storageUrl(bucket, key), pathname: key, size: info.ContentLength || 0, uploadedAt: info.LastModified || new Date(0), contentType: info.ContentType };
  } catch { return null; }
}

export async function copyFile(sourceUrl: string, destinationPathname: string): Promise<UploadResult> {
  const source = fromUrl(sourceUrl);
  const head = await client().send(new HeadObjectCommand({ Bucket: source.bucket, Key: source.key }));
  const response = await client().send(new GetObjectCommand({ Bucket: source.bucket, Key: source.key }));
  const bytes = await response.Body?.transformToByteArray();
  if (!bytes) throw new Error('Objek sumber kosong atau tidak dapat dibaca.');
  return uploadFile(destinationPathname, Buffer.from(bytes), { contentType: head.ContentType });
}

export async function listFolder(folderPath: string): Promise<BlobFile[]> {
  const result = await listFiles({ prefix: folderPath });
  return result.blobs;
}

export async function deleteFolder(folderPath: string): Promise<number> {
  const files = await listFolder(folderPath);
  await deleteFiles(files.map((file) => file.url));
  return files.length;
}

export async function getFolderSize(folderPath: string): Promise<number> {
  const files = await listFolder(folderPath);
  return files.reduce((total, file) => total + file.size, 0);
}

export function generateFilename(originalName: string, prefix?: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).slice(2, 8);
  const ext = originalName.split('.').pop() || '';
  const base = originalName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9]/g, '-');
  return `${[prefix, base, timestamp, random].filter(Boolean).join('-')}.${ext}`;
}

export async function fileExists(url: string): Promise<boolean> { return (await getFileInfo(url)) !== null; }
export function getFileExtension(url: string): string { return new URL(url, 'https://localhost').pathname.split('.').pop() || ''; }
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${parseFloat((bytes / 1024 ** index).toFixed(2))} ${units[index]}`;
}

import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createNeonJwt } from '@/lib/neon/jwt';

const dataApiUrl = process.env.NEXT_PUBLIC_NEON_DATA_API_URL;
const storageUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const storageKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
let neonAdmin: SupabaseClient | null = null;
let storageAdmin: SupabaseClient | null = null;

function getNeonAdmin(): SupabaseClient {
  if (!neonAdmin) {
    if (!dataApiUrl) throw new Error('Set NEXT_PUBLIC_NEON_DATA_API_URL to the Neon Data API URL.');
    neonAdmin = createClient(dataApiUrl, 'neon-data-api', {
      auth: { persistSession: false, autoRefreshToken: false },
      accessToken: async () => createNeonJwt(null, 'service_role'),
      global: { fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(15000) }) },
    });
  }
  return neonAdmin;
}

function getStorageAdmin(): SupabaseClient {
  if (!storageAdmin) {
    if (!storageUrl || !storageKey) {
      throw new Error('Supabase Storage is still used for uploaded files. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    }
    storageAdmin = createClient(storageUrl, storageKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return storageAdmin;
}

export const supabaseAdmin = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = prop === 'storage' ? getStorageAdmin() : getNeonAdmin();
    const value = (client as any)[prop];
    return typeof value === 'function' ? value.bind(client) : value;
  },
  has(_target, prop) {
    const client = prop === 'storage' ? getStorageAdmin() : getNeonAdmin();
    return prop in (client as any);
  },
});

export async function safeRpc(fnName: string, payload?: any) {
  try {
    return await (supabaseAdmin as any).rpc(fnName, payload);
  } catch (error) {
    console.warn('safeRpc failed', fnName, error);
    return { data: null, error };
  }
}

export async function fetchUserRole(userId: string): Promise<string | null> {
  try {
    const { data, error } = await supabaseAdmin.from('users').select('role').eq('id', userId).single();
    if (error) return null;
    return (data?.role || '').trim().toLowerCase() || null;
  } catch (error) {
    console.warn('fetchUserRole exception', error);
    return null;
  }
}

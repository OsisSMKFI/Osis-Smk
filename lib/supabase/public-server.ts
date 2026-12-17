import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let publicClient: SupabaseClient | null = null;

/** Read-only server client for data covered by public SELECT policies. */
export function getSupabasePublicServer(): SupabaseClient {
  if (publicClient) return publicClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !publishableKey) {
    throw new Error('Supabase public client is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }

  publicClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (url: RequestInfo | URL, init?: RequestInit) => {
        const timeoutSignal = AbortSignal.timeout(8000);
        return fetch(url, {
          ...init,
          signal: init?.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal,
        });
      },
    },
  });

  return publicClient;
}

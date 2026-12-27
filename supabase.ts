'use client';
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { site } from '@/config/site';

let client: SupabaseClient | null = null;
/** Browser client. Uses the anon key only; RLS is the security boundary. */
export function db(): SupabaseClient {
  client ??= createBrowserClient(site.supabaseUrl || 'http://unconfigured.invalid', site.supabaseAnonKey || 'unconfigured');
  return client;
}

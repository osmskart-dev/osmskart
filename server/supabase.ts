import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DatabaseState } from './store.js';

const STATE_TABLE = 'osmskart_state';
const STATE_ROW_ID = 'default';

let cachedClient: SupabaseClient | null = null;
let cachedClientKey = '';

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

function getSupabaseClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL?.trim() || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !serviceRoleKey) {
    throw new Error('Supabase environment variables are not configured.');
  }
  const cacheKey = `${url}:${serviceRoleKey.slice(0, 8)}:${serviceRoleKey.length}`;
  if (!cachedClient || cachedClientKey !== cacheKey) {
    cachedClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedClientKey = cacheKey;
  }
  return cachedClient;
}

export interface RemoteStateRow {
  data: Partial<DatabaseState>;
  version: number;
}

export async function fetchSupabaseState(): Promise<RemoteStateRow | null> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from(STATE_TABLE)
    .select('data, version')
    .eq('id', STATE_ROW_ID)
    .maybeSingle();

  if (error) {
    console.error('Supabase fetch error:', error.code || error.message);
    throw new Error('Database read failed. Verify Supabase credentials and schema.');
  }
  if (!data) return null;
  return {
    data: data.data as Partial<DatabaseState>,
    version: typeof data.version === 'number' ? data.version : 1,
  };
}

export async function insertInitialSupabaseState(
  state: DatabaseState
): Promise<{ inserted: boolean; version: number }> {
  const client = getSupabaseClient();
  const { error } = await client.from(STATE_TABLE).insert({
    id: STATE_ROW_ID,
    data: state,
    version: 1,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    // Primary key conflict means another cold-start instance seeded the row first.
    if (error.code === '23505') {
      return { inserted: false, version: 1 };
    }
    console.error('Supabase seed insert error:', error.code || error.message);
    throw new Error('Database initialization failed. Verify supabase/schema.sql was executed.');
  }
  return { inserted: true, version: 1 };
}

export async function compareAndSwapSupabaseState(
  state: DatabaseState,
  expectedVersion: number
): Promise<{ ok: boolean; newVersion?: number }> {
  const client = getSupabaseClient();
  const nextVersion = expectedVersion + 1;
  const { data, error } = await client
    .from(STATE_TABLE)
    .update({
      data: state,
      version: nextVersion,
      updated_at: new Date().toISOString(),
    })
    .eq('id', STATE_ROW_ID)
    .eq('version', expectedVersion)
    .select('version')
    .maybeSingle();

  if (error) {
    console.error('Supabase update error:', error.code || error.message);
    throw new Error('Database write failed.');
  }
  if (!data) {
    // Optimistic lock mismatch: another request updated the row concurrently.
    return { ok: false };
  }
  return { ok: true, newVersion: nextVersion };
}

// Public client settings. The "publishable" key is safe to ship in the browser:
// what each login may read or write is enforced by Row Level Security in Supabase.
export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://enaoorebqieeihfdcncb.supabase.co';

export const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_RaQ6LbdR6wkECpDpC85W0w_wY4ECQwg';

// The shop owner types "om"; Supabase needs an email, so we add this domain.
export const LOGIN_EMAIL_DOMAIN = '@omagarbatti.app';

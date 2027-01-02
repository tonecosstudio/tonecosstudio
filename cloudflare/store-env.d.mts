type Env = Readonly<Record<string, string>>;
export const STORE_SUPABASE: Readonly<Record<"VITE_SUPABASE_URL" | "VITE_SUPABASE_PUBLISHABLE_KEY", string>>;
export const STORE_MODE: Env;
export const STORE_CONTACT: Env;
export const STORE_OPEN: Env;
export const STORE_LAUNCHED: boolean;
export const STORE_RELEASE: Env;

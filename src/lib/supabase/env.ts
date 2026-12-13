export function publicEnv(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function appOrigin(fallback: string): string {
  return (process.env.NEXT_PUBLIC_APP_URL || fallback).replace(/\/$/, "");
}

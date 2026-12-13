"use client";

import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/supabase/env";

export function createBrowserSupabase() {
  const env = publicEnv();
  if (!env) return null;
  return createBrowserClient(env.url, env.anonKey);
}

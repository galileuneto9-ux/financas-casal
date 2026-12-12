export type AuthHash =
  | { kind: "session"; accessToken: string; refreshToken: string; type: string | null }
  | { kind: "error"; message: string }
  | { kind: "empty" };

/** Lê o fragmento padrão do Supabase: #access_token&refresh_token ou #error. */
export function parseAuthHash(hash: string): AuthHash {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw.trim()) return { kind: "empty" };
  const params = new URLSearchParams(raw);
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const errorText = params.get("error_description") || params.get("error");
  if (accessToken && refreshToken) {
    return { kind: "session", accessToken, refreshToken, type: params.get("type") };
  }
  if (errorText) return { kind: "error", message: friendlyAuthError(errorText) };
  return { kind: "empty" };
}

export function friendlyAuthError(raw: string): string {
  const text = raw.replace(/\+/g, " ");
  if (/expir|invalid|otp_expired|access_denied|usado/i.test(text)) {
    return "Este link expirou ou já foi usado. Peça outro.";
  }
  return "Não foi possível abrir este link. Peça outro.";
}

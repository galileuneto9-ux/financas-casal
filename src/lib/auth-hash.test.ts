import { describe, expect, it } from "vitest";
import { parseAuthHash } from "@/lib/auth-hash";

describe("fragmento do link do Supabase", () => {
  it("lê access_token e refresh_token de convite e de recuperação", () => {
    const recovery = parseAuthHash("#access_token=aaa&refresh_token=bbb&type=recovery");
    expect(recovery).toEqual({ kind: "session", accessToken: "aaa", refreshToken: "bbb", type: "recovery" });
    const invite = parseAuthHash("access_token=ccc&refresh_token=ddd&type=invite");
    expect(invite).toEqual({ kind: "session", accessToken: "ccc", refreshToken: "ddd", type: "invite" });
  });

  it("traduz link expirado e não trata erro como sessão", () => {
    const expired = parseAuthHash("#error=access_denied&error_description=Email+link+is+invalid+or+has+expired");
    expect(expired.kind).toBe("error");
    if (expired.kind === "error") expect(expired.message).toMatch(/expirou/);
    expect(parseAuthHash("#error=otp_expired").kind).toBe("error");
  });

  it("ignora fragmento vazio ou incompleto", () => {
    expect(parseAuthHash("")).toEqual({ kind: "empty" });
    expect(parseAuthHash("#")).toEqual({ kind: "empty" });
    expect(parseAuthHash("#access_token=so-o-access")).toEqual({ kind: "empty" });
  });
});

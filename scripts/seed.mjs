import { createClient } from "@supabase/supabase-js";

if (process.env.NODE_ENV === "production" || process.env.SEED_ENABLED !== "true") {
  console.error("Seed desligado. Fora de produção, defina SEED_ENABLED=true. Nunca rode com dado real.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltam NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const password = "senha-ficticia-casa";
const ana = await admin.auth.admin.createUser({ email: "ana.ficticia@example.com", password, email_confirm: true });
if (ana.error) throw ana.error;
const user = ana.data.user;
const supabase = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
await supabase.auth.signInWithPassword({ email: "ana.ficticia@example.com", password });
const house = await supabase.rpc("bootstrap_household", { household_name: "Casa Fictícia", display_name: "Ana Fictícia" });
if (house.error) throw house.error;
console.log("Casa fictícia criada para", user.email, house.data);
console.log("Senha fictícia só deste script. Apague o usuário quando terminar.");

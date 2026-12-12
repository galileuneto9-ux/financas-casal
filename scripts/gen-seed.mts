import { writeFileSync } from "node:fs";
import { renderSeedSql } from "../src/lib/render-seed-sql.ts";

writeFileSync("supabase/migrations/20261212120200_seed.sql", renderSeedSql());
console.log("seed sql escrito");

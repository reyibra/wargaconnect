import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const envContent = fs.readFileSync(".env", "utf8");
const getEnvVal = (key) => {
  const match = envContent.match(new RegExp(`^${key}="([^"]+)"`, "m"));
  return match ? match[1] : null;
};

const SUPABASE_URL = getEnvVal("SUPABASE_URL") || getEnvVal("VITE_SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = getEnvVal("SUPABASE_SERVICE_ROLE_KEY");

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

async function run() {
  const [
    { count: pc, error: pe },
    { count: ac, error: ae },
    { count: rc, error: re },
    { count: tc, error: te },
  ] = await Promise.all([
    supabase
      .from("bills")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_approval"),
    supabase.from("bills").select("id", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("bills").select("id", { count: "exact", head: true }).eq("status", "archived"),
    supabase.from("bills").select("id", { count: "exact", head: true }),
  ]);

  console.log("Counts:", { pc, ac, rc, tc });
  console.log("Errors:", { pe, ae, re, te });
}

run();

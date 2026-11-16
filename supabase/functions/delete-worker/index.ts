import { createClient } from "https://esm.sh/@supabase/supabase-js@2.116.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SECRET_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return reply(500, { error: "Server configuration missing" });
    const admin = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: caller, error: authError } = await admin.auth.getUser(token);
    if (authError || !caller.user) return reply(401, { error: "Invalid session" });
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("role, active, must_change_password").eq("id", caller.user.id).single();
    if (profileError || !profile?.active || profile.role !== "admin" || profile.must_change_password) {
      return reply(403, { error: "Admin permission required" });
    }
    const { workerId } = await req.json();
    if (typeof workerId !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(workerId)) {
      return reply(400, { error: "Valid worker ID required" });
    }
    const { data: needsDeletion, error: prepareError } = await admin.rpc("prepare_worker_deletion", {
      p_worker_id: workerId, p_actor_id: caller.user.id,
    });
    if (prepareError) return reply(400, { error: prepareError.message });
    if (!needsDeletion) return reply(200, { deleted: true });
    const { error: deletionError } = await admin.auth.admin.deleteUser(workerId, true);
    if (deletionError) return reply(500, { error: deletionError.message, pending: true });
    const { data: result, error: resultError } = await admin.from("profiles")
      .select("account_deleted_at").eq("id", workerId).single();
    if (resultError || !result?.account_deleted_at) {
      return reply(500, { error: "Deletion could not be confirmed. Retry from the worker profile.", pending: true });
    }
    return reply(200, { deleted: true });
  } catch {
    return reply(500, { error: "Could not complete deletion. Refresh the worker profile and retry." });
  }
});

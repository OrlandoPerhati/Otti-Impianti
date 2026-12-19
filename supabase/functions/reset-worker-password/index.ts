import { createClient } from "https://esm.sh/@supabase/supabase-js@2.116.0";

// Lets the owner give a worker or supervisor a new temporary password, for example
// after they forgot theirs. At the next login the app makes them choose their own.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {status, headers: {...corsHeaders, "Content-Type": "application/json"}});
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers: corsHeaders});
  if (req.method !== "POST") return reply(405, {error: "Method not allowed", code: "invalid_request"});
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SECRET_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return reply(500, {error: "Server configuration missing", code: "server_error"});
    const admin = createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false}});
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const {data: caller, error: authError} = await admin.auth.getUser(token);
    if (authError || !caller.user) return reply(401, {error: "Invalid session", code: "forbidden"});
    const {data: actor, error: actorError} = await admin.from("profiles")
      .select("role,active,must_change_password,account_deletion_requested_at,account_deleted_at").eq("id", caller.user.id).single();
    if (actorError || actor?.role !== "admin" || !actor.active || actor.must_change_password ||
        actor.account_deletion_requested_at || actor.account_deleted_at) {
      return reply(403, {error: "Admin permission required", code: "forbidden"});
    }

    let input;
    try { input = await req.json(); } catch { return reply(400, {error: "Invalid request", code: "invalid_request"}); }
    if (!input || typeof input !== "object" || Array.isArray(input) ||
        Object.keys(input).some((field) => !["workerId", "temporaryPassword"].includes(field))) {
      return reply(400, {error: "Invalid request", code: "invalid_request"});
    }
    const {workerId: rawWorkerId, temporaryPassword} = input;
    if (typeof rawWorkerId !== "string" || !uuid.test(rawWorkerId)) {
      return reply(400, {error: "Valid worker ID required", code: "invalid_request"});
    }
    // The app's password screens ask for at least 8 characters. Auth hashes passwords
    // with bcrypt, which reads at most 72 bytes.
    if (typeof temporaryPassword !== "string" || temporaryPassword.length < 8 ||
        new TextEncoder().encode(temporaryPassword).length > 72) {
      return reply(400, {error: "The temporary password needs 8 to 72 characters", code: "invalid_password"});
    }
    const workerId = rawWorkerId.toLowerCase();
    if (workerId === caller.user.id.toLowerCase()) {
      return reply(400, {error: "Change your own password from your account settings", code: "own_account"});
    }
    const {data: target, error: targetError} = await admin.from("profiles")
      .select("full_name,role,active,account_deletion_requested_at,account_deleted_at").eq("id", workerId).single();
    if (targetError || !target || !["worker", "supervisor"].includes(target.role) || !target.active ||
        target.account_deletion_requested_at || target.account_deleted_at) {
      return reply(409, {error: "Only active worker accounts can get a temporary password", code: "account_unavailable"});
    }

    const {data: updated, error: updateError} = await admin.auth.admin.updateUserById(workerId, {password: temporaryPassword});
    if (updateError) {
      const weak = (updateError as {code?: string}).code === "weak_password";
      return reply(400, {error: updateError.message, code: weak ? "weak_password" : "update_failed"});
    }
    if (updated.user?.id !== workerId) {
      return reply(500, {error: "The password change could not be confirmed", code: "update_failed"});
    }
    // Only after the password update: a database trigger (record_password_change)
    // clears this flag whenever a login password changes.
    const {data: flagged, error: flagError} = await admin.from("profiles")
      .update({must_change_password: true}).eq("id", workerId).select("must_change_password").single();
    if (flagError || flagged?.must_change_password !== true) {
      return reply(500, {error: "The worker would not be asked to replace the password. Try again.", code: "update_failed"});
    }

    // The activity log records who did it and for whom, never the password.
    const {error: auditError} = await admin.from("audit_log").insert({
      actor_id: caller.user.id,
      action: "worker_password_reset",
      entity_type: "profile",
      entity_id: workerId,
      metadata: {full_name: target.full_name},
    });
    if (auditError) console.error("Temporary password audit write failed", auditError.code);
    return reply(200, {updated: true});
  } catch {
    return reply(500, {error: "Could not set the temporary password. Try again.", code: "server_error"});
  }
});

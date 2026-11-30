import { createClient } from "https://esm.sh/@supabase/supabase-js@2.116.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {status, headers: {...corsHeaders,"Content-Type":"application/json"}});
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:corsHeaders});
  if (req.method !== "POST") return reply(405,{error:"Method not allowed"});
  try {
    const url=Deno.env.get("SUPABASE_URL");
    const key=Deno.env.get("SUPABASE_SECRET_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return reply(500,{error:"Server configuration missing"});
    const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const token=(req.headers.get("Authorization") || "").replace(/^Bearer\s+/i,"");
    const {data:caller,error:authError}=await admin.auth.getUser(token);
    if (authError || !caller.user) return reply(401,{error:"Invalid session"});
    const {data:actor,error:actorError}=await admin.from("profiles")
      .select("role,active,must_change_password,account_deletion_requested_at,account_deleted_at").eq("id",caller.user.id).single();
    if (actorError || actor?.role!=="admin" || !actor.active || actor.must_change_password || actor.account_deletion_requested_at || actor.account_deleted_at) {
      return reply(403,{error:"Admin permission required"});
    }
    let input;
    try {input=await req.json();} catch {return reply(400,{error:"Invalid request"});}
    if (!input || typeof input!=="object" || Object.keys(input).some(k=>!['userId','email'].includes(k))) return reply(400,{error:"Invalid request"});
    const rawUserId=input.userId; const email=typeof input.email==="string" ? input.email.trim().toLowerCase() : "";
    if (typeof rawUserId!=="string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(rawUserId) || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400,{error:"Valid account and email required"});
    const userId=rawUserId.toLowerCase();
    if (userId===caller.user.id.toLowerCase()) return reply(400,{error:"Use the verified email-change flow for your own account"});
    const {data:target,error:targetError}=await admin.from("profiles").select("full_name,account_deletion_requested_at,account_deleted_at").eq("id",userId).single();
    if (targetError || !target || target.account_deletion_requested_at || target.account_deleted_at) return reply(404,{error:"Account not found or deletion is pending"});
    const {data:identity,error:identityError}=await admin.auth.admin.getUserById(userId);
    if (identityError || !identity.user) return reply(404,{error:"Login account not found"});
    if (identity.user.email?.toLowerCase()===email) return reply(200,{updated:true});
    const {data:updated,error:updateError}=await admin.auth.admin.updateUserById(userId,{email});
    if (updateError) return reply(400,{error:updateError.message});
    if (updated.user?.id!==userId || updated.user.email?.toLowerCase()!==email) return reply(500,{error:"The email change could not be confirmed"});
    const {error:auditError}=await admin.from("audit_log").insert({actor_id:caller.user.id,action:"account_email_changed",entity_type:"profile",entity_id:userId,
      metadata:{full_name:target.full_name,previous_email:identity.user.email,email}});
    if (auditError) console.error("Account email audit write failed",auditError.code);
    return reply(200,{updated:true});
  } catch {return reply(500,{error:"Could not update the account email. Try again."});}
});

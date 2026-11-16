import { createClient } from "https://esm.sh/@supabase/supabase-js@2.116.0";

function businessDateISO(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values: Record<string, string> = {};
  for (const part of parts) values[part.type] = part.value;

  return `${values.year}-${values.month}-${values.day}`;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const secretKey =
      Deno.env.get("SUPABASE_SECRET_KEY") ||
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");

    if (!supabaseUrl || !secretKey || !token) {
      throw new Error("Server configuration or authorization missing");
    }

    const admin = createClient(supabaseUrl, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: callerData, error: callerError } =
      await admin.auth.getUser(token);
    if (callerError || !callerData.user) throw new Error("Invalid session");

    const { data: callerProfile, error: callerProfileError } = await admin
      .from("profiles")
      .select("role, active, must_change_password")
      .eq("id", callerData.user.id)
      .single();

    if (
      callerProfileError ||
      !callerProfile?.active ||
      callerProfile.role !== "admin" || callerProfile.must_change_password
    ) {
      return new Response(
        JSON.stringify({ error: "Admin permission required" }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const body = await req.json();
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const fullName = String(body.fullName || "").trim();
    const phone = String(body.phone || "").trim();
    const role = body.role === "supervisor" ? "supervisor" : "worker";
    const employmentLevel = String(body.employmentLevel || "operaio_1");
    if (
      ![
        "apprendista",
        "operaio_1",
        "operaio_2",
        "operaio_3",
        "caposquadra",
      ].includes(employmentLevel)
    )
      throw new Error("Invalid employment level");
    const temporaryPassword = String(body.temporaryPassword || "");
    const jobSiteId = body.jobSiteId ? String(body.jobSiteId) : null;

    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Valid email required");
    if (fullName.length < 2) throw new Error("Full name required");
    if (temporaryPassword.length < 8)
      throw new Error("Temporary password must be at least 8 characters");

    if (jobSiteId) {
      const { data: site, error } = await admin
        .from("job_sites")
        .select("id")
        .eq("id", jobSiteId)
        .neq("status", "cancelled")
        .single();
      if (error || !site) throw new Error("Initial job site is not available");
    }
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

    if (createError || !created.user)
      throw createError || new Error("Could not create worker");

    const workerId = created.user.id;

    const { error: profileError } = await admin
      .from("profiles")
      .update({
        full_name: fullName,
        phone: phone || null,
        role,
        employment_level: employmentLevel,
        active: true,
        must_change_password: true,
      })
      .eq("id", workerId);

    if (profileError) {
      await admin.auth.admin.deleteUser(workerId);
      throw profileError;
    }

    if (jobSiteId) {
      const { error: assignmentError } = await admin
        .from("job_assignments")
        .insert({
          job_site_id: jobSiteId,
          worker_id: workerId,
          assigned_on: businessDateISO(),
          active: true,
        });
      if (assignmentError) {
        const { error: cleanupError } =
          await admin.auth.admin.deleteUser(workerId);
        if (cleanupError) {
          await admin
            .from("profiles")
            .update({ active: false })
            .eq("id", workerId);
          throw new Error(
            `Account setup failed. Account ${workerId} needs administrator cleanup before retrying.`,
          );
        }
        throw new Error(assignmentError.message);
      }
    }

    await admin.from("audit_log").insert({
      actor_id: callerData.user.id,
      action: "worker_created",
      entity_type: "profile",
      entity_id: workerId,
      metadata: { email, role, job_site_id: jobSiteId },
    });

    return new Response(JSON.stringify({ id: workerId, email }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});

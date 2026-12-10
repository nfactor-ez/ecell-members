import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { PortalIdentity } from "@/lib/auth-types";
import type { Role } from "@/lib/types";

export const isDemoMode = () => process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === "true";

const isSupabaseConfigured = () => Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

const toRole = (tier: string): Role => {
  if (tier === "board" || tier === "executive" || tier === "associate") return tier;
  throw new Error(`Unsupported member tier: ${tier}`);
};

export async function requirePortalIdentity(): Promise<{ member: PortalIdentity | null; demoMode: boolean }> {
  if (isDemoMode()) return { member: null, demoMode: true };
  if (!isSupabaseConfigured()) redirect("/login?error=configuration");

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data, error } = await supabase
    .from("members")
    .select("id,email,full_name,tier,avatar_url,department:departments(name)")
    .eq("auth_user_id", user.id)
    .eq("active", true)
    .maybeSingle();

  if (error || !data) redirect("/unauthorized");

  const departmentRelation = data.department as { name?: string } | { name?: string }[] | null;
  const department = Array.isArray(departmentRelation)
    ? departmentRelation[0]?.name ?? null
    : departmentRelation?.name ?? null;

  return {
    demoMode: false,
    member: {
      id: data.id,
      email: data.email,
      name: data.full_name,
      role: toRole(data.tier),
      department,
      avatarUrl: data.avatar_url,
    },
  };
}


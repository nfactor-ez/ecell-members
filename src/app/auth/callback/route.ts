import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const appOrigin = process.env.NEXT_PUBLIC_APP_URL || url.origin;
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/login?error=missing_code", appOrigin));
  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=oauth", appOrigin));
  const { error: linkError } = await supabase.rpc("link_preapproved_member");
  if (linkError) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/unauthorized", appOrigin));
  }
  return NextResponse.redirect(new URL("/", appOrigin));
}

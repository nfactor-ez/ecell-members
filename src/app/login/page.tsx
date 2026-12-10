"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const errorMessages: Record<string, string> = {
  configuration: "Google sign-in is not configured yet. Add the Supabase environment variables first.",
  missing_code: "Google did not return a sign-in code. Please try again.",
  oauth: "Google sign-in could not be completed. Please try again.",
};

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get("error");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (error) setErrorMessage(errorMessages[error] || "Sign-in failed. Please try again.");
  }, []);

  const signIn = async () => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setErrorMessage(errorMessages.configuration);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: "select_account" } },
    });
    if (error) {
      setLoading(false);
      setErrorMessage(error.message);
    }
  };

  return <main className="login-page">
    <section className="login-brand-panel">
      <div className="login-brand"><span><Image src="/ecell-logo.webp" width={30} height={30} alt="E-Cell MIT" /></span><b>E-CELL MIT</b></div>
      <div className="login-copy"><p>MEMBER OPERATIONS</p><h1>Show up.<br/><em>Stand out.</em></h1><span>One place to fill publicity slots, verify attendance, and see the impact you’re making.</span></div>
      <p className="login-foot">MIT MANIPAL · OFFICIAL ENTREPRENEURSHIP CELL</p>
    </section>
    <section className="login-form-panel">
      <div className="login-form-card"><span className="secure-mark"><ShieldCheck size={23}/></span><p className="eyebrow">MEMBERS ONLY</p><h2>Welcome to operations</h2><p className="login-description">Continue with the exact Google account approved by your Board. No separate password is needed.</p><button onClick={signIn} className="google-btn" disabled={loading}>{loading ? <LoaderCircle className="spin" size={18}/> : <span className="google-g">G</span>}<b>{loading ? "Opening Google…" : "Continue with Google"}</b>{!loading && <ArrowRight size={17}/>}</button>{errorMessage && <p className="login-error" role="alert">{errorMessage}</p>}<div className="login-rule"><CheckCircle2 size={15}/><span>Only active, preapproved Google emails can enter</span></div><p className="login-help">Using an unapproved account? Contact your E-Cell Board administrator.</p></div>
    </section>
  </main>;
}

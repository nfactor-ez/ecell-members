"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="fatal-error"><span><AlertTriangle size={27}/></span><h1>We couldn’t load this page</h1><p>Your account is safe. A portal service returned unexpected data; retry now or come back shortly.</p><button className="primary-btn" onClick={reset}><RefreshCw size={16}/> Try again</button></main>;
}

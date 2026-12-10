import Link from "next/link";
import { ShieldX } from "lucide-react";

export default function UnauthorizedPage() {
  return <main className="access-page"><div><span><ShieldX size={30}/></span><p>ACCESS NOT APPROVED</p><h1>This Google account isn’t on the member list.</h1><p>Ask a Board member to add your exact Google email, then try again. If your membership was recently updated, sign out of Google before retrying.</p><Link href="/login">Try another Google account</Link></div></main>;
}

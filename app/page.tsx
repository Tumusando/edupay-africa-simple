"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { initializePi } from "@/lib/pi-client";
import { HeroSection } from "@/components/hero-section";
import { ServicesManager } from "@/components/services-manager";
import { StatsSection } from "@/components/stats-section";
import { FeaturesSection } from "@/components/features-section";
import { CTASection } from "@/components/cta-section";
import { MobileNav } from "@/components/mobile-nav";
import { QuickActionsBar } from "@/components/quick-actions-bar";
import { StudentRegistration } from "@/components/student-registration";
import { OnlineCoursesPreview } from "@/components/online-courses-preview";
import { Footer } from "@/components/footer";
import { LiveChatWidget } from "@/components/live-chat-widget";

declare global { interface Window { Pi: any; } }

export default function HomePage() {
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const preparePi = async () => {
      await initializePi();
      if (!cancelled) { setSdkReady(true); setSdkError(null); }
    };
    preparePi().catch(error => { if (!cancelled) setSdkError(error instanceof Error ? error.message : "Pi SDK initialization failed"); });
    return () => { cancelled = true; };
  }, []);

  const handleLogin = async () => {
    try {
      setLoading(true); setSdkError(null);
      if (!sdkReady || !window.Pi) throw new Error("Pi SDK is not ready");
      const auth = await Promise.race([
        window.Pi.authenticate(["username", "payments"], (payment: { identifier?: string }) => console.warn("Incomplete Pi payment", payment?.identifier)),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Pi sign-in did not respond. Open this registered app in Pi Browser and retry.")), 30000)),
      ]);
      if (!auth?.user?.username || !auth?.accessToken) throw new Error("Pi login did not return a valid account");
      setUsername(auth.user.username);
    } catch (error) { setSdkError(error instanceof Error ? error.message : "Authentication failed"); }
    finally { setLoading(false); }
  };

  return <div className="min-h-screen bg-background">
    <MobileNav />
    <div className="text-center p-5">
      {username ? <><h2>Welcome to EduPay Africa, {username} 👋</h2><Link href="/learning" className="mt-2 inline-block rounded bg-primary px-5 py-3 text-primary-foreground">Browse verified courses</Link><br /><Link href="/history" className="mt-2 inline-block text-primary">View transaction history</Link><br /><button onClick={() => setUsername(null)} className="mt-2 rounded bg-destructive px-4 py-2 text-white">Logout</button></>
        : <><button onClick={handleLogin} disabled={loading || !sdkReady} className="rounded bg-primary px-5 py-3 text-primary-foreground disabled:opacity-60">{loading ? "Connecting to Pi…" : sdkReady ? "Login with Pi" : "Preparing Pi…"}</button><br /><Link href="/schools" className="mt-2 inline-block text-sm text-primary underline">School Management (for authorized school staff)</Link></>}
      {sdkError && <p role="alert" className="mt-3 text-destructive">{sdkError}</p>}
    </div>
    <main><HeroSection /><StudentRegistration /><OnlineCoursesPreview /><ServicesManager /><StatsSection /><FeaturesSection /><CTASection /></main>
    <Footer /><QuickActionsBar /><LiveChatWidget />
  </div>;
}

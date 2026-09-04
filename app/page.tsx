"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PI_PAYMENT_CONFIG } from "@/lib/pi-platform";

declare global {
  interface Window {
    Pi: any;
  }
}

// UI Components
import { HeroSection } from "@/components/hero-section";
import { ServicesManager } from "@/components/services-manager";
import { StatsSection } from "@/components/stats-section";
import { FeaturesSection } from "@/components/features-section";
import { CTASection } from "@/components/cta-section";
import { MobileNav } from "@/components/mobile-nav";
import { QuickActionsBar } from "@/components/quick-actions-bar";
import { OnlineCoursesPreview } from "@/components/online-courses-preview";
import { Footer } from "@/components/footer";
import { LiveChatWidget } from "@/components/live-chat-widget";

export default function HomePage() {
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [piAccessToken, setPiAccessToken] = useState<string | null>(null);
  const [paymentInProgress, setPaymentInProgress] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const initializePi = async () => {
      const deadline = Date.now() + 10_000;
      while (!window.Pi && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      if (!window.Pi) {
        throw new Error("Pi SDK did not load. Open this app in Pi Browser and try again.");
      }

      if (!initialized.current) {
        await Promise.resolve(
          window.Pi.init({
            version: PI_PAYMENT_CONFIG.sdkVersion,
            sandbox: PI_PAYMENT_CONFIG.sandbox,
          })
        );
        initialized.current = true;
      }

      if (!cancelled) {
        setSdkReady(true);
        setSdkError(null);
        console.info("[pi-payment] SDK initialized for Sandbox");
      }
    };

    initializePi().catch((error) => {
      console.error("[pi-payment] SDK initialization failed", error);
      if (!cancelled) {
        setSdkError(
          error instanceof Error ? error.message : "Pi SDK initialization failed"
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async () => {
    try {
      setLoading(true);
      setUsername(null);
      setIsAuthenticated(false);
      setPiAccessToken(null);

      if (!sdkReady || !window.Pi) {
        alert(sdkError || "Pi SDK is not ready");
        return;
      }

      const auth = await window.Pi.authenticate(
        ["username", "payments"],
        (payment: { identifier?: string }) => {
          console.warn("[pi-payment] incomplete Pi payment found", {
            paymentId: payment?.identifier,
          });
        }
      );

      const user = auth?.user?.username;

      if (user && auth?.accessToken) {
        setUsername(user);
        setIsAuthenticated(true);
        setPiAccessToken(auth.accessToken);
        console.info("[pi-payment] authentication completed", { username: user });
      } else {
        setUsername(null);
        setIsAuthenticated(false);
        alert("Login failed");
      }
    } catch (err) {
      console.error("AUTH ERROR:", err);

      alert("Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setUsername(null);
    setIsAuthenticated(false);
    setPiAccessToken(null);

    alert("Logged out");
  };

  const callPaymentRoute = async (
    path: "/api/payments/approve" | "/api/payments/complete",
    body: Record<string, string | number>
  ) => {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      ...(piAccessToken
        ? { headers: { "Content-Type": "application/json", Authorization: `Bearer ${piAccessToken}` } }
        : {}),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success !== true) {
      throw new Error(data.error || `Pi payment request failed (${response.status})`);
    }
  };

  const handlePayment = async () => {
    try {
      if (!sdkReady || !window.Pi) {
        alert("Pi SDK not ready");
        return;
      }

      if (!isAuthenticated) {
        alert("Please authenticate with Pi before making a payment");
        return;
      }

      setPaymentInProgress(true);

      const paymentData = {
        amount: 0.01,
        memo: "EduPay Test Payment",
        metadata: {
          type: "test-payment",
        },
      };

      await window.Pi.createPayment(paymentData, {
        onReadyForServerApproval: async (paymentId: string) => {
          console.info("[pi-payment] requesting server approval", { paymentId });
          await callPaymentRoute("/api/payments/approve", { paymentId });
          console.info("[pi-payment] server approval completed", { paymentId });
        },

        onReadyForServerCompletion: async (
          paymentId: string,
          txid: string
        ) => {
          console.info("[pi-payment] requesting server completion", { paymentId, txid });
          await callPaymentRoute("/api/payments/complete", {
            paymentId,
            txid,
          });
          console.info("[pi-payment] payment completed", { paymentId, txid });

          alert("Payment successful 🎉");
        },

        onCancel: (paymentId: string) => {
          console.info("[pi-payment] payment cancelled", { paymentId });
          setPaymentInProgress(false);
          alert("Payment cancelled");
        },

        onError: (error: any) => {
          console.error("[pi-payment] payment error", error);
          setPaymentInProgress(false);
          alert("Payment failed");
        },
      });
    } catch (error) {
      console.error("[pi-payment] payment flow failed", error);
      alert(error instanceof Error ? error.message : "Payment failed");
    } finally {
      setPaymentInProgress(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <MobileNav />

      {/* AUTH AREA */}
      <div style={{ textAlign: "center", padding: 20 }}>
        {username ? (
          <>
            <h2>Welcome to EduPay Africa, {username} 👋</h2>

            <Link
              href="/learning"
              style={{ display: "inline-block", marginTop: 10, padding: "12px 20px", background: "#00b894", color: "#fff", borderRadius: 8 }}
            >
              Browse verified courses
            </Link>

            <br />

            <Link
              href="/history"
              style={{ display: "inline-block", marginTop: 10, color: "#6c5ce7" }}
            >
              View transaction history
            </Link>

            <br />

            <button
              onClick={handleLogout}
              style={{
                marginTop: 10,
                padding: "10px 16px",
                background: "#d63031",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                cursor: "pointer",
              }}
            >
              Logout
            </button>
          </>
        ) : (
          <button
            onClick={handleLogin}
            disabled={loading || !sdkReady}
            style={{
              padding: "12px 20px",
              background: "#6c5ce7",
              color: "#fff",
              border: "none",
              borderRadius: 8,
              cursor: "pointer",
            }}
          >
            {loading ? "Loading..." : sdkReady ? "Login with Pi" : "Preparing Pi..."}
          </button>
        )}
        {sdkError && (
          <p role="alert" style={{ color: "#d63031", marginTop: 12 }}>
            {sdkError}
          </p>
        )}
      </div>

      {/* APP CONTENT */}
      <main>
        <HeroSection />
        <OnlineCoursesPreview />
        <ServicesManager />
        <StatsSection />
        <FeaturesSection />
        <CTASection />
      </main>

      <Footer />
      <QuickActionsBar />
      <LiveChatWidget />
    </div>
  );
}

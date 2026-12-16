"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

/**
 * Error boundary for every /dashboard route.
 *
 * Exists so that a backend failure (most often the database being unreachable)
 * is shown as what it is. Previously these failures were swallowed and turned
 * into a redirect to /sign-in, which made a working login look broken.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard error boundary:", error);
  }, [error]);

  const isDbDown = error.name === "DatabaseUnavailableError";

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-slate-200/90 bg-white/95 p-8 shadow-2xl shadow-slate-950/5 text-center">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 mb-4 border border-amber-200">
          <AlertTriangle className="h-6 w-6" />
        </div>

        <h2 className="text-xl font-black text-slate-950 tracking-tight">
          {isDbDown ? "Can't reach the database" : "Something went wrong"}
        </h2>

        <p className="text-xs text-slate-500 mt-2 leading-relaxed">
          {isDbDown
            ? "You are signed in correctly — our database is not responding right now, so your dashboard can't load. This is on our side, not your account."
            : "We hit an unexpected error loading this page. Your account and progress are safe."}
        </p>

        <button
          onClick={reset}
          className="mt-6 w-full flex items-center justify-center gap-2 rounded-2xl bg-[#0f172a] hover:bg-slate-800 text-white font-black py-3.5 text-xs shadow-lg shadow-black/10 transition-all hover:scale-[1.01] active:scale-[0.98] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Try again</span>
        </button>

        {error.digest && (
          <p className="mt-4 text-[10px] font-mono text-slate-400">
            Reference: {error.digest}
          </p>
        )}
      </div>
    </main>
  );
}

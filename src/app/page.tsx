import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Globe,
  Layers,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { getCurrentHost } from "@/modules/auth/auth.session";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const host = await getCurrentHost().catch(() => null);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="h-8 w-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <CalendarCheck className="h-4 w-4" />
            </span>
            <span className="text-lg text-slate-900">Schedula</span>
          </Link>

          <nav className="flex items-center gap-3">
            <Link
              href="/book/charan"
              className="hidden sm:inline-flex text-sm font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Demo Booking Page
            </Link>
            {host ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 text-sm font-medium bg-slate-900 text-white px-4 py-2 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-medium text-slate-700 hover:text-slate-900 px-3 py-2 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  Log in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 text-sm font-medium bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors shadow-xs"
                >
                  Get started
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-20 sm:pt-24 sm:pb-24">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 mb-6">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
              Powered by Aiven PostgreSQL, Valkey &amp; Kafka
            </div>

            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 leading-[1.12]">
              Appointment scheduling without the back-and-forth.
            </h1>
            <p className="mt-5 text-lg text-slate-600 leading-relaxed max-w-2xl">
              Configure your working hours, define appointment types, and share one clean booking
              link. Guests pick a slot in their own time zone while Schedula guarantees zero
              double-bookings.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={host ? "/dashboard" : "/register"}
                className="inline-flex items-center gap-2 bg-blue-600 text-white font-medium text-sm px-5 py-3 rounded-lg hover:bg-blue-700 transition-colors shadow-xs"
              >
                {host ? "Open Host Dashboard" : "Create your booking link"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/book/charan"
                className="inline-flex items-center gap-2 border border-slate-200 bg-white text-slate-700 font-medium text-sm px-5 py-3 rounded-lg hover:bg-slate-50 transition-colors"
              >
                View live demo (/book/charan)
              </Link>
            </div>
          </div>

          <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                <Clock className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Dynamic Availability</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Calculates open slots from working hours, break windows, buffer times, minimum
                notice, and blocked dates in real time.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Zero Double-Bookings</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Atomic Valkey slot locks and idempotency keys paired with PostgreSQL transactions
                and GIST exclusion constraints.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
                <Zap className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">Event-Driven Alerts</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Transactional outbox records every booking and cancellation, publishing reliable
                events through Aiven Kafka to the notification worker.
              </p>
            </div>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-slate-50/70 py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
            <div className="flex items-start gap-3">
              <Globe className="h-5 w-5 text-slate-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-900">Time-zone intelligent</p>
                <p className="text-slate-600 mt-1">
                  Hosts configure rules in their local time zone; guests view and book in theirs.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Layers className="h-5 w-5 text-slate-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-900">Modular monolith</p>
                <p className="text-slate-600 mt-1">
                  Independent domain services behind clean Next.js Route Handlers and repositories.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CalendarCheck className="h-5 w-5 text-slate-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-900">Built for teams &amp; mentors</p>
                <p className="text-slate-600 mt-1">
                  Ideal for student mentoring, technical consultations, and client onboarding calls.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>Schedula — Appointment Scheduling SaaS</span>
          <span>Next.js · Aiven PostgreSQL · Aiven Valkey · Aiven Kafka</span>
        </div>
      </footer>
    </div>
  );
}

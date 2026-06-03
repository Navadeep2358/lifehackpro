import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  Sparkles,
  Target,
  Flame,
  BarChart3,
  CheckCircle2,
  Trophy,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LifeTrack Pro — Premium productivity & habit tracker" },
      {
        name: "description",
        content:
          "Build streaks, crush tasks, level up your life. LifeTrack Pro is the beautiful productivity OS you've been waiting for.",
      },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: Target, title: "Today's Tasks", desc: "Prioritize, track progress, hit due dates." },
  { icon: Flame, title: "Streak Center", desc: "Study, gym, reading, sleep, custom — never break the chain." },
  { icon: Sparkles, title: "Habit Tracker", desc: "Daily check-ins with a beautiful calendar heatmap." },
  { icon: BarChart3, title: "Analytics", desc: "Weekly + monthly insights that actually motivate you." },
  { icon: CheckCircle2, title: "Weekly Planner", desc: "Recurring rituals on the days that matter." },
  { icon: Trophy, title: "Milestones & XP", desc: "Level up. Earn badges. Stay addicted to growth." },
];

function Landing() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) navigate({ to: "/dashboard" });
  }, [user, loading, navigate]);

  return (
    <div className="min-h-screen">
      {/* Nav */}
      <header className="sticky top-0 z-30 w-full">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl gradient-primary glow">
              <Sparkles className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-lg font-semibold tracking-tight">LifeTrack Pro</span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link
              to="/auth"
              className="rounded-lg px-4 py-2 text-sm text-muted-foreground hover:text-foreground"
            >
              Sign in
            </Link>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="rounded-xl gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground glow transition-transform hover:scale-105"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative mx-auto max-w-7xl px-6 pt-16 pb-24 md:pt-28 md:pb-32">
        <div className="mx-auto max-w-3xl text-center animate-fade-in">
          <span className="inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-primary-glow animate-pulse" />
            Your personal productivity OS
          </span>
          <h1 className="mt-6 text-5xl font-bold tracking-tight md:text-7xl">
            Track your life.<br />
            <span className="gradient-text">Level up daily.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground md:text-lg">
            Tasks, habits, streaks, milestones — beautifully unified. Build momentum with a productivity app that feels as good as it works.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="inline-flex items-center gap-2 rounded-xl gradient-primary px-6 py-3 text-sm font-medium text-primary-foreground glow transition-transform hover:scale-105"
            >
              Start free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/auth"
              className="inline-flex items-center gap-2 rounded-xl glass px-6 py-3 text-sm font-medium hover:bg-accent"
            >
              Sign in
            </Link>
          </div>
        </div>

        {/* Glass preview card */}
        <div className="relative mx-auto mt-20 max-w-5xl animate-scale-in">
          <div className="absolute -inset-x-10 -top-10 -bottom-10 -z-10 rounded-[3rem] opacity-60 blur-3xl"
               style={{ background: "var(--gradient-glow)" }} />
          <div className="glass-strong rounded-3xl p-3">
            <div className="rounded-2xl bg-background/40 p-6 md:p-10">
              <div className="grid gap-4 md:grid-cols-3">
                {[
                  { label: "Productivity", value: "87%", grad: true },
                  { label: "Current streak", value: "23 days" },
                  { label: "Tasks done today", value: "12 / 15" },
                ].map((s, i) => (
                  <div key={i} className="glass rounded-2xl p-5">
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">{s.label}</div>
                    <div className={`mt-2 text-3xl font-semibold ${s.grad ? "gradient-text" : ""}`}>{s.value}</div>
                  </div>
                ))}
              </div>
              <div className="mt-6 grid gap-3 md:grid-cols-2">
                {["Morning meditation", "Workout · Push day", "Read 30 pages", "Inbox zero"].map((t, i) => (
                  <div key={i} className="glass flex items-center gap-3 rounded-xl px-4 py-3">
                    <CheckCircle2 className="h-5 w-5 text-primary-glow" />
                    <span className="text-sm">{t}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-6 pb-24">
        <div className="text-center">
          <h2 className="text-3xl font-bold md:text-4xl">Everything you need. Nothing you don't.</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Ten features designed to compound — so showing up daily pays off bigger every week.
          </p>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <div
              key={f.title}
              className="glass group rounded-2xl p-6 transition-all hover:-translate-y-1 hover:glow"
              style={{ animation: `fade-in 0.5s ease-out ${i * 60}ms both` }}
            >
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl gradient-primary text-primary-foreground">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-5xl px-6 pb-24">
        <div className="glass-strong relative overflow-hidden rounded-3xl p-10 text-center md:p-16">
          <div className="absolute inset-0 -z-10 opacity-50" style={{ background: "var(--gradient-glow)" }} />
          <h2 className="text-3xl font-bold md:text-5xl">Your best year starts today.</h2>
          <p className="mx-auto mt-4 max-w-lg text-muted-foreground">
            Free to start. No credit card. Just open the app and begin a streak that changes everything.
          </p>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="mt-8 inline-flex items-center gap-2 rounded-xl gradient-primary px-7 py-3.5 text-base font-medium text-primary-foreground glow transition-transform hover:scale-105"
          >
            Create your account <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-border/50 py-8 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} LifeTrack Pro. Built for momentum.
      </footer>
    </div>
  );
}

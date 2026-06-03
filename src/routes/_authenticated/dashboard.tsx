import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  CheckSquare,
  Flame,
  Trophy,
  Sparkles,
  Plus,
  TrendingUp,
  Target,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/AppShell";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — LifeTrack Pro" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { user } = useAuth();

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("id", user!.id).single();
      return data;
    },
    enabled: !!user,
  });

  const today = format(new Date(), "yyyy-MM-dd");

  const { data: todayTasks } = useQuery({
    queryKey: ["tasks-today", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("tasks").select("*").eq("user_id", user!.id).order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!user,
  });

  const { data: streaks } = useQuery({
    queryKey: ["streaks", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("streaks").select("*").eq("user_id", user!.id).order("current_streak", { ascending: false });
      return data ?? [];
    },
    enabled: !!user,
  });

  const { data: logs } = useQuery({
    queryKey: ["daily-logs-7", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("daily_logs")
        .select("*")
        .eq("user_id", user!.id)
        .order("log_date", { ascending: false })
        .limit(7);
      return (data ?? []).reverse();
    },
    enabled: !!user,
  });

  const totalTasks = todayTasks?.length ?? 0;
  const completedTasks = todayTasks?.filter((t) => t.completed).length ?? 0;
  const productivityScore = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const topStreak = streaks?.[0];

  const chartData = (logs ?? []).map((l) => ({
    day: format(new Date(l.log_date), "EEE"),
    score: l.productivity_score,
  }));
  if (chartData.length === 0) {
    for (let i = 6; i >= 0; i--) {
      chartData.push({ day: format(new Date(Date.now() - i * 86400000), "EEE"), score: 0 });
    }
    if (totalTasks) chartData[chartData.length - 1].score = productivityScore;
  }

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  })();

  const name = profile?.display_name || user?.email?.split("@")[0] || "friend";

  return (
    <>
      <PageHeader
        title={`${greeting}, ${name} 👋`}
        subtitle={format(new Date(), "EEEE, MMMM d")}
      />

      {/* Stat grid */}
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard
          icon={TrendingUp}
          label="Productivity"
          value={`${productivityScore}%`}
          accent
        />
        <StatCard
          icon={CheckSquare}
          label="Tasks today"
          value={`${completedTasks} / ${totalTasks}`}
        />
        <StatCard
          icon={Flame}
          label="Top streak"
          value={topStreak ? `${topStreak.current_streak}d` : "—"}
          sub={topStreak?.name}
        />
        <StatCard icon={Trophy} label="XP / Level" value={`${profile?.xp ?? 0}`} sub={`Lvl ${profile?.level ?? 1}`} />
      </div>

      {/* Chart */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="glass rounded-2xl p-6 lg:col-span-2 animate-fade-in">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold">7-day productivity</h3>
              <p className="text-xs text-muted-foreground">Daily completion score</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ left: -10, right: 10 }}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="oklch(0.62 0.22 295)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="oklch(0.62 0.22 295)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" stroke="currentColor" tick={{ fontSize: 11 }} className="text-muted-foreground" />
                <YAxis stroke="currentColor" tick={{ fontSize: 11 }} className="text-muted-foreground" />
                <Tooltip
                  contentStyle={{
                    background: "oklch(0.22 0.045 275)",
                    border: "1px solid oklch(1 0 0 / 0.08)",
                    borderRadius: 12,
                    color: "white",
                  }}
                />
                <Area type="monotone" dataKey="score" stroke="oklch(0.7 0.22 290)" strokeWidth={2.5} fill="url(#g1)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Streaks summary */}
        <div className="glass rounded-2xl p-6 animate-fade-in">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold">Active streaks</h3>
            <Link to="/streaks" className="text-xs text-primary-glow hover:underline">View all</Link>
          </div>
          {streaks && streaks.length > 0 ? (
            <ul className="space-y-3">
              {streaks.slice(0, 4).map((s) => (
                <li key={s.id} className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `${s.color}25`, color: s.color }}>
                    <Flame className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{s.name}</div>
                    <div className="text-xs text-muted-foreground">Best {s.best_streak}d</div>
                  </div>
                  <div className="text-sm font-semibold">{s.current_streak}d</div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyMini text="No streaks yet" to="/streaks" cta="Start one" />
          )}
        </div>
      </div>

      {/* Today's tasks preview + quick actions */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="glass rounded-2xl p-6 lg:col-span-2 animate-fade-in">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold">Today's tasks</h3>
            <Link to="/tasks" className="text-xs text-primary-glow hover:underline">Open</Link>
          </div>
          {todayTasks && todayTasks.length > 0 ? (
            <ul className="space-y-2">
              {todayTasks.slice(0, 6).map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-xl bg-accent/40 px-4 py-3">
                  <span className={`h-2 w-2 rounded-full ${t.completed ? "bg-success" : "bg-primary-glow"}`} />
                  <span className={`flex-1 text-sm ${t.completed ? "line-through text-muted-foreground" : ""}`}>{t.title}</span>
                  <span className="text-xs uppercase text-muted-foreground">{t.priority}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyMini text="Inbox zero — add a task to start" to="/tasks" cta="Add task" />
          )}
        </div>
        <div className="glass rounded-2xl p-6 animate-fade-in">
          <h3 className="mb-4 text-base font-semibold">Quick actions</h3>
          <div className="grid gap-2">
            <QuickAction to="/tasks" icon={Plus} label="New task" />
            <QuickAction to="/habits" icon={Sparkles} label="Track habit" />
            <QuickAction to="/streaks" icon={Flame} label="Log streak" />
            <QuickAction to="/analytics" icon={Target} label="View analytics" />
          </div>
        </div>
      </div>
    </>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div className="glass rounded-2xl p-5 animate-scale-in">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className={`mt-2 text-3xl font-semibold ${accent ? "gradient-text" : ""}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function QuickAction({ to, icon: Icon, label }: { to: string; icon: React.ComponentType<{ className?: string }>; label: string }) {
  return (
    <Link to={to} className="glass flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition hover:bg-accent">
      <Icon className="h-4 w-4 text-primary-glow" /> {label}
    </Link>
  );
}

function EmptyMini({ text, to, cta }: { text: string; to: string; cta: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border/60 px-4 py-8 text-center">
      <p className="text-sm text-muted-foreground">{text}</p>
      <Link to={to} className="mt-3 inline-block rounded-lg gradient-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
        {cta}
      </Link>
    </div>
  );
}

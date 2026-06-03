import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { format, subDays } from "date-fns";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/AppShell";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({ meta: [{ title: "Analytics — LifeTrack Pro" }] }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { user } = useAuth();

  const { data: tasks } = useQuery({
    queryKey: ["tasks-all", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("tasks").select("*").eq("user_id", user!.id);
      return data ?? [];
    },
    enabled: !!user,
  });

  const { data: habitLogs } = useQuery({
    queryKey: ["habit-logs-30", user?.id],
    queryFn: async () => {
      const since = format(subDays(new Date(), 29), "yyyy-MM-dd");
      const { data } = await supabase.from("habit_logs").select("*").eq("user_id", user!.id).gte("log_date", since);
      return data ?? [];
    },
    enabled: !!user,
  });

  // Weekly bar (last 7 days completed tasks)
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const d = format(subDays(new Date(), 6 - i), "yyyy-MM-dd");
    const count = (tasks ?? []).filter((t) => t.completed_at?.startsWith(d)).length;
    return { day: format(subDays(new Date(), 6 - i), "EEE"), tasks: count };
  });

  // Monthly bar (30 days)
  const monthly = Array.from({ length: 30 }, (_, i) => {
    const d = format(subDays(new Date(), 29 - i), "yyyy-MM-dd");
    const count = (habitLogs ?? []).filter((l) => l.log_date === d).length;
    return { day: format(subDays(new Date(), 29 - i), "d"), habits: count };
  });

  const totalTasks = tasks?.length ?? 0;
  const doneTasks = tasks?.filter((t) => t.completed).length ?? 0;
  const completion = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const categories = aggregateBy(tasks ?? [], "priority");
  const PIE_COLORS = ["oklch(0.65 0.24 25)", "oklch(0.78 0.17 75)", "oklch(0.72 0.18 155)"];

  return (
    <>
      <PageHeader title="Analytics" subtitle="The data that proves you're growing." />

      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Total tasks" value={totalTasks.toString()} />
        <Stat label="Completed" value={doneTasks.toString()} />
        <Stat label="Completion %" value={`${completion}%`} accent />
        <Stat label="Habits logged (30d)" value={(habitLogs?.length ?? 0).toString()} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <ChartCard title="Weekly tasks completed" className="lg:col-span-2">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={weekly}>
              <CartesianGrid strokeDasharray="3 3" stroke="oklch(1 0 0 / 0.06)" />
              <XAxis dataKey="day" stroke="currentColor" tick={{ fontSize: 11 }} className="text-muted-foreground" />
              <YAxis stroke="currentColor" tick={{ fontSize: 11 }} className="text-muted-foreground" />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "oklch(1 0 0 / 0.04)" }} />
              <Bar dataKey="tasks" fill="oklch(0.62 0.22 295)" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Priority breakdown">
          {categories.length === 0 ? (
            <div className="grid h-[260px] place-items-center text-sm text-muted-foreground">No data yet</div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={categories} dataKey="value" nameKey="key" cx="50%" cy="50%" outerRadius={80} innerRadius={50} paddingAngle={3}>
                  {categories.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Monthly habit consistency" className="lg:col-span-3">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="oklch(1 0 0 / 0.06)" />
              <XAxis dataKey="day" stroke="currentColor" tick={{ fontSize: 10 }} className="text-muted-foreground" />
              <YAxis stroke="currentColor" tick={{ fontSize: 11 }} className="text-muted-foreground" />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "oklch(1 0 0 / 0.04)" }} />
              <Bar dataKey="habits" fill="oklch(0.6 0.2 250)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="mt-6 glass rounded-2xl p-6 animate-fade-in">
        <h3 className="text-base font-semibold">Performance insights</h3>
        <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
          <li>• Completion rate {completion}% — {completion >= 70 ? "you're crushing it." : completion >= 40 ? "solid progress, push a little harder." : "small steps. Try fewer, easier tasks."}</li>
          <li>• You logged {habitLogs?.length ?? 0} habit check-ins in the last 30 days.</li>
          <li>• Best weekday: <span className="text-foreground">{bestDay(weekly)}</span></li>
        </ul>
      </div>
    </>
  );
}

function bestDay(weekly: { day: string; tasks: number }[]) {
  if (!weekly.length) return "—";
  const m = weekly.reduce((a, b) => (a.tasks >= b.tasks ? a : b));
  return m.tasks ? m.day : "—";
}

function aggregateBy<T extends Record<string, unknown>>(arr: T[], key: keyof T) {
  const map = new Map<string, number>();
  for (const item of arr) {
    const k = String(item[key]);
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return Array.from(map, ([key, value]) => ({ key, value }));
}

const tooltipStyle = {
  background: "oklch(0.22 0.045 275)",
  border: "1px solid oklch(1 0 0 / 0.08)",
  borderRadius: 12,
  color: "white",
};

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="glass rounded-2xl p-5 animate-scale-in">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-2 text-3xl font-semibold ${accent ? "gradient-text" : ""}`}>{value}</div>
    </div>
  );
}

function ChartCard({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`glass rounded-2xl p-6 animate-fade-in ${className ?? ""}`}>
      <h3 className="mb-4 text-base font-semibold">{title}</h3>
      {children}
    </div>
  );
}

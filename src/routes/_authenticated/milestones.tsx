import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Star, Award, Crown, Zap } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/AppShell";

const TIERS = [
  { lvl: 1, name: "Beginner", xp: 0, icon: Star },
  { lvl: 2, name: "Apprentice", xp: 100, icon: Star },
  { lvl: 3, name: "Achiever", xp: 300, icon: Award },
  { lvl: 5, name: "Strategist", xp: 1000, icon: Zap },
  { lvl: 10, name: "Master", xp: 5000, icon: Crown },
  { lvl: 25, name: "Legend", xp: 25000, icon: Trophy },
];

export const Route = createFileRoute("/_authenticated/milestones")({
  head: () => ({ meta: [{ title: "Milestones — LifeTrack Pro" }] }),
  component: MilestonesPage,
});

function MilestonesPage() {
  const { user } = useAuth();

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("id", user!.id).single();
      return data;
    },
    enabled: !!user,
  });

  const { data: tasks } = useQuery({
    queryKey: ["tasks-all", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("tasks").select("*").eq("user_id", user!.id);
      return data ?? [];
    },
    enabled: !!user,
  });

  const { data: streaks } = useQuery({
    queryKey: ["streaks", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("streaks").select("*").eq("user_id", user!.id);
      return data ?? [];
    },
    enabled: !!user,
  });

  // XP = 10 per completed task + 5 per current streak day
  const completedTasks = tasks?.filter((t) => t.completed).length ?? 0;
  const totalStreakDays = (streaks ?? []).reduce((a, s) => a + s.current_streak, 0);
  const xp = completedTasks * 10 + totalStreakDays * 5 + (profile?.xp ?? 0);
  const tier = [...TIERS].reverse().find((t) => xp >= t.xp) ?? TIERS[0];
  const nextTier = TIERS.find((t) => t.xp > xp);
  const progress = nextTier ? ((xp - tier.xp) / (nextTier.xp - tier.xp)) * 100 : 100;

  const ACHIEVEMENTS = [
    { id: "first-task", name: "First step", desc: "Complete your first task", got: completedTasks >= 1, icon: Star },
    { id: "ten-tasks", name: "Productive", desc: "Complete 10 tasks", got: completedTasks >= 10, icon: Award },
    { id: "fifty-tasks", name: "Machine", desc: "Complete 50 tasks", got: completedTasks >= 50, icon: Zap },
    { id: "first-streak", name: "Spark", desc: "Start your first streak", got: (streaks?.length ?? 0) >= 1, icon: Trophy },
    { id: "week-streak", name: "Week One", desc: "Reach a 7-day streak", got: (streaks ?? []).some((s) => s.best_streak >= 7), icon: Crown },
    { id: "month-streak", name: "Month Master", desc: "Reach a 30-day streak", got: (streaks ?? []).some((s) => s.best_streak >= 30), icon: Crown },
  ];

  return (
    <>
      <PageHeader title="Milestones" subtitle="Level up. Earn badges. Keep climbing." />

      {/* XP card */}
      <div className="glass relative overflow-hidden rounded-3xl p-8 animate-fade-in">
        <div className="absolute inset-0 -z-10 opacity-60" style={{ background: "var(--gradient-glow)" }} />
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Current tier</div>
            <div className="mt-1 flex items-center gap-3">
              <tier.icon className="h-10 w-10 text-primary-glow" />
              <div>
                <div className="text-3xl font-bold gradient-text">{tier.name}</div>
                <div className="text-sm text-muted-foreground">Level {tier.lvl}</div>
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Total XP</div>
            <div className="text-4xl font-bold">{xp.toLocaleString()}</div>
            {nextTier && <div className="text-xs text-muted-foreground">Next: {nextTier.name} · {nextTier.xp.toLocaleString()} XP</div>}
          </div>
        </div>
        <div className="mt-6 h-3 overflow-hidden rounded-full bg-muted">
          <div className="h-full gradient-primary transition-all" style={{ width: `${Math.min(100, progress)}%` }} />
        </div>
      </div>

      {/* Achievements */}
      <h3 className="mt-10 mb-4 text-lg font-semibold">Achievements</h3>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {ACHIEVEMENTS.map((a) => (
          <div key={a.id} className={`glass flex items-center gap-4 rounded-2xl p-5 animate-fade-in ${!a.got ? "opacity-50" : ""}`}>
            <div className={`grid h-12 w-12 place-items-center rounded-2xl ${a.got ? "gradient-primary glow text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
              <a.icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{a.name}</div>
              <div className="text-xs text-muted-foreground">{a.desc}</div>
            </div>
            {a.got && <span className="text-xs font-medium text-success">Unlocked</span>}
          </div>
        ))}
      </div>

      {/* Leaderboard-style personal stats */}
      <h3 className="mt-10 mb-4 text-lg font-semibold">Personal records</h3>
      <div className="glass rounded-2xl divide-y divide-border/60 animate-fade-in">
        <Row label="Tasks completed" value={completedTasks} />
        <Row label="Active streaks" value={streaks?.length ?? 0} />
        <Row label="Longest streak" value={`${Math.max(0, ...(streaks ?? []).map((s) => s.best_streak))} days`} />
        <Row label="Member since" value={profile?.created_at ? format(new Date(profile.created_at), "MMM d, yyyy") : "—"} />
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between px-6 py-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold">{value}</span>
    </div>
  );
}

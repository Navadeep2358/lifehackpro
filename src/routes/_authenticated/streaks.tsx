import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Flame, Trophy, Trash2, Check } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/AppShell";
import { Dialog, Input, Select, EmptyState, SkeletonList } from "./tasks";
import { toast } from "sonner";

interface Streak {
  id: string;
  name: string;
  type: string;
  color: string;
  current_streak: number;
  best_streak: number;
  last_logged_date: string | null;
}

const PRESETS = [
  { name: "Study Streak", type: "study", color: "#8b5cf6" },
  { name: "Gym Streak", type: "gym", color: "#ef4444" },
  { name: "Reading Streak", type: "reading", color: "#3b82f6" },
  { name: "Sleep Streak", type: "sleep", color: "#06b6d4" },
];

export const Route = createFileRoute("/_authenticated/streaks")({
  head: () => ({ meta: [{ title: "Streak Center — LifeTrack Pro" }] }),
  component: StreaksPage,
});

function StreaksPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["streaks", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("streaks").select("*").eq("user_id", user!.id).order("current_streak", { ascending: false });
      return (data ?? []) as Streak[];
    },
    enabled: !!user,
  });

  const logToday = useMutation({
    mutationFn: async (s: Streak) => {
      const today = format(new Date(), "yyyy-MM-dd");
      if (s.last_logged_date === today) return;
      const yesterday = format(new Date(Date.now() - 86400000), "yyyy-MM-dd");
      const continuing = s.last_logged_date === yesterday;
      const current = continuing ? s.current_streak + 1 : 1;
      const best = Math.max(s.best_streak, current);
      const { error } = await supabase.from("streaks").update({ current_streak: current, best_streak: best, last_logged_date: today }).eq("id", s.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["streaks"] });
      toast.success("Streak logged! 🔥");
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("streaks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["streaks"] });
      toast.success("Removed");
    },
  });

  const seedDefaults = useMutation({
    mutationFn: async () => {
      const rows = PRESETS.map((p) => ({ user_id: user!.id, name: p.name, type: p.type, color: p.color }));
      const { error } = await supabase.from("streaks").insert(rows);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["streaks"] }),
  });

  return (
    <>
      <PageHeader
        title="Streak Center"
        subtitle="Never break the chain."
        actions={
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-xl gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground glow">
            <Plus className="h-4 w-4" /> Custom streak
          </button>
        }
      />

      {isLoading ? (
        <SkeletonList />
      ) : !data || data.length === 0 ? (
        <div className="glass rounded-3xl p-12 text-center animate-fade-in">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl gradient-primary glow">
            <Flame className="h-6 w-6 text-primary-foreground" />
          </div>
          <h3 className="mt-4 text-lg font-semibold">Start tracking streaks</h3>
          <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">Add the four default streaks to get going, or create your own.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button onClick={() => seedDefaults.mutate()} className="rounded-xl gradient-primary px-5 py-2.5 text-sm font-medium text-primary-foreground glow">Add 4 defaults</button>
            <button onClick={() => setOpen(true)} className="rounded-xl glass px-5 py-2.5 text-sm font-medium">Custom streak</button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((s) => {
            const today = format(new Date(), "yyyy-MM-dd");
            const loggedToday = s.last_logged_date === today;
            const badge = badgeFor(s.best_streak);
            return (
              <div key={s.id} className="glass relative overflow-hidden rounded-2xl p-6 animate-fade-in">
                <div className="absolute inset-0 -z-10 opacity-50" style={{ background: `radial-gradient(60% 60% at 100% 0%, ${s.color}33, transparent 70%)` }} />
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl glow" style={{ background: s.color, color: "white" }}>
                      <Flame className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="font-semibold">{s.name}</div>
                      <div className="text-xs uppercase tracking-wider text-muted-foreground">{s.type}</div>
                    </div>
                  </div>
                  <button onClick={() => remove.mutate(s.id)} className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-5 flex items-end gap-6">
                  <div>
                    <div className="text-xs text-muted-foreground">Current</div>
                    <div className="text-4xl font-bold gradient-text">{s.current_streak}<span className="text-base text-muted-foreground"> d</span></div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Best</div>
                    <div className="text-2xl font-semibold">{s.best_streak}d</div>
                  </div>
                  {badge && (
                    <div className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-accent/60 px-3 py-1 text-xs">
                      <Trophy className="h-3.5 w-3.5 text-warning" /> {badge}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => logToday.mutate(s)}
                  disabled={loggedToday}
                  className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                    loggedToday ? "bg-success/15 text-success" : "gradient-primary text-primary-foreground glow hover:scale-[1.01]"
                  }`}
                >
                  {loggedToday ? <><Check className="h-4 w-4" /> Logged today</> : "Log today"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {open && <StreakDialog onClose={() => setOpen(false)} onSaved={() => { setOpen(false); qc.invalidateQueries({ queryKey: ["streaks"] }); }} />}
    </>
  );
}

function badgeFor(best: number): string | null {
  if (best >= 365) return "Year Master";
  if (best >= 100) return "Centurion";
  if (best >= 30) return "Month Warrior";
  if (best >= 7) return "Week One";
  return null;
}

function StreakDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [type, setType] = useState("custom");
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.from("streaks").insert({ user_id: user!.id, name, type, color: "#8b5cf6" });
      if (error) throw error;
      toast.success("Streak added");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog onClose={onClose} title="Custom streak">
      <form onSubmit={save} className="space-y-3">
        <Input label="Name" required value={name} onChange={setName} />
        <Select label="Type" value={type} onChange={setType} options={[
          { value: "custom", label: "Custom" },
          { value: "study", label: "Study" },
          { value: "gym", label: "Gym" },
          { value: "reading", label: "Reading" },
          { value: "sleep", label: "Sleep" },
          { value: "meditation", label: "Meditation" },
        ]} />
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm hover:bg-accent">Cancel</button>
          <button disabled={busy} className="rounded-xl gradient-primary px-5 py-2 text-sm font-medium text-primary-foreground glow">{busy ? "Saving…" : "Add"}</button>
        </div>
      </form>
    </Dialog>
  );
}

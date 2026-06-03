import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Trash2, Check, Sparkles } from "lucide-react";
import { format, subDays, startOfDay } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/AppShell";
import { Dialog, Input, EmptyState, SkeletonList } from "./tasks";
import { toast } from "sonner";

interface Habit {
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string;
}
interface HabitLog {
  id: string;
  habit_id: string;
  log_date: string;
}

const COLORS = ["#8b5cf6", "#3b82f6", "#06b6d4", "#10b981", "#f59e0b", "#ef4444", "#ec4899"];

export const Route = createFileRoute("/_authenticated/habits")({
  head: () => ({ meta: [{ title: "Habits — LifeTrack Pro" }] }),
  component: HabitsPage,
});

function HabitsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: habits, isLoading } = useQuery({
    queryKey: ["habits", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("habits").select("*").eq("user_id", user!.id).order("created_at");
      return (data ?? []) as Habit[];
    },
    enabled: !!user,
  });

  const since = format(subDays(new Date(), 90), "yyyy-MM-dd");
  const { data: logs } = useQuery({
    queryKey: ["habit-logs", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("habit_logs").select("*").eq("user_id", user!.id).gte("log_date", since);
      return (data ?? []) as HabitLog[];
    },
    enabled: !!user,
  });

  const today = format(new Date(), "yyyy-MM-dd");
  const isCompletedToday = (habitId: string) => logs?.some((l) => l.habit_id === habitId && l.log_date === today);

  const toggleToday = useMutation({
    mutationFn: async (habit: Habit) => {
      const done = isCompletedToday(habit.id);
      if (done) {
        const existing = logs!.find((l) => l.habit_id === habit.id && l.log_date === today)!;
        const { error } = await supabase.from("habit_logs").delete().eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("habit_logs").insert({ user_id: user!.id, habit_id: habit.id, log_date: today });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["habit-logs"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("habits").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["habits"] });
      qc.invalidateQueries({ queryKey: ["habit-logs"] });
      toast.success("Habit deleted");
    },
  });

  return (
    <>
      <PageHeader
        title="Habits"
        subtitle="Small daily wins, compounding fast."
        actions={
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-xl gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground glow">
            <Plus className="h-4 w-4" /> New habit
          </button>
        }
      />

      {isLoading ? (
        <SkeletonList />
      ) : !habits || habits.length === 0 ? (
        <EmptyState title="No habits yet" desc="Add your first habit and start your daily streak." cta="Add habit" onClick={() => setOpen(true)} />
      ) : (
        <div className="space-y-4">
          {habits.map((h) => (
            <HabitRow key={h.id} habit={h} logs={logs ?? []} done={!!isCompletedToday(h.id)} onToggle={() => toggleToday.mutate(h)} onRemove={() => remove.mutate(h.id)} />
          ))}
        </div>
      )}

      {open && <HabitDialog onClose={() => setOpen(false)} onSaved={() => { setOpen(false); qc.invalidateQueries({ queryKey: ["habits"] }); }} />}
    </>
  );
}

function HabitRow({ habit, logs, done, onToggle, onRemove }: { habit: Habit; logs: HabitLog[]; done: boolean; onToggle: () => void; onRemove: () => void }) {
  const days = Array.from({ length: 90 }, (_, i) => format(subDays(startOfDay(new Date()), 89 - i), "yyyy-MM-dd"));
  const set = new Set(logs.filter((l) => l.habit_id === habit.id).map((l) => l.log_date));

  // Compute streak
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (set.has(days[i])) streak++;
    else break;
  }
  const total = set.size;

  return (
    <div className="glass rounded-2xl p-5 animate-fade-in">
      <div className="flex items-center gap-4">
        <button onClick={onToggle} className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl transition ${done ? "glow" : ""}`} style={{ background: done ? habit.color : `${habit.color}22`, color: done ? "white" : habit.color }}>
          {done ? <Check className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{habit.name}</div>
          <div className="text-xs text-muted-foreground">{streak}-day streak · {total} total</div>
        </div>
        <button onClick={onRemove} className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Heatmap */}
      <div className="mt-4 grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto" style={{ gridAutoColumns: "minmax(12px, 1fr)" }}>
        {days.map((d) => {
          const on = set.has(d);
          return (
            <div
              key={d}
              title={`${d}${on ? " ✓" : ""}`}
              className="h-3 rounded-sm"
              style={{ background: on ? habit.color : "oklch(0.3 0.03 280 / 0.4)" }}
            />
          );
        })}
      </div>
    </div>
  );
}

function HabitDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [color, setColor] = useState("#8b5cf6");
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.from("habits").insert({ user_id: user!.id, name, description: desc || null, color });
      if (error) throw error;
      toast.success("Habit added");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog onClose={onClose} title="New habit">
      <form onSubmit={save} className="space-y-3">
        <Input label="Name" required value={name} onChange={setName} />
        <Input label="Description" value={desc} onChange={setDesc} />
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Color</label>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} className={`h-8 w-8 rounded-lg ${color === c ? "ring-2 ring-offset-2 ring-offset-background ring-foreground" : ""}`} style={{ background: c }} />
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm hover:bg-accent">Cancel</button>
          <button disabled={busy} className="rounded-xl gradient-primary px-5 py-2 text-sm font-medium text-primary-foreground glow">{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Dialog>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import { Plus, Trash2, Edit3, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/AppShell";
import { Dialog, Input, EmptyState, SkeletonList } from "./tasks";
import { toast } from "sonner";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const COLORS = ["#8b5cf6", "#3b82f6", "#06b6d4", "#10b981", "#f59e0b", "#ef4444", "#ec4899"];

interface Weekly {
  id: string;
  title: string;
  weekdays: number[];
  category: string | null;
  color: string;
  active: boolean;
}

export const Route = createFileRoute("/_authenticated/weekly")({
  head: () => ({ meta: [{ title: "Weekly Planner — LifeTrack Pro" }] }),
  component: WeeklyPage,
});

// ─── Module-level sync lock ────────────────────────────────────────────────
// Prevents duplicate inserts when React strict-mode / fast-refresh fires
// useEffect twice, or when the user navigates away and back quickly.
let syncInProgress = false;
let lastSyncedDate = ""; // "yyyy-mm-dd" — only sync once per calendar day

/**
 * Syncs today's active weekly rituals into the tasks table.
 *
 * Duplicate-proof strategy:
 *   • We store the weekly_task id inside the description as a fingerprint:
 *     "🔁 Weekly ritual [id:<uuid>]"
 *   • On each run we fetch TODAY's existing tasks whose description contains
 *     that fingerprint, so title changes or re-runs never cause duplicates.
 *   • A module-level lock + "already synced today" date guard prevents
 *     race conditions from React strict-mode double-invokes.
 */
export async function syncWeeklyToTasks(userId: string, force = false): Promise<number> {
  const todayStr = new Date().toISOString().slice(0, 10);

  // Already synced today and not a forced manual sync → skip silently
  if (!force && lastSyncedDate === todayStr) return 0;
  // Another call is mid-flight → skip
  if (syncInProgress) return 0;

  syncInProgress = true;
  try {
    // JS getDay(): 0=Sun,1=Mon…6=Sat  →  remap to 0=Mon…6=Sun
    const jsDay = new Date().getDay();
    const todayIndex = jsDay === 0 ? 6 : jsDay - 1;

    // 1. Fetch all active weekly rituals for this user
    const { data: weeklies, error: wErr } = await supabase
      .from("weekly_tasks")
      .select("*")
      .eq("user_id", userId)
      .eq("active", true);
    if (wErr) throw wErr;

    // 2. Keep only those scheduled for today
    const todayRituals = (weeklies ?? []).filter((w: Weekly) =>
      w.weekdays.includes(todayIndex)
    );
    if (todayRituals.length === 0) { lastSyncedDate = todayStr; return 0; }

    // 3. Fetch today's tasks — look for our fingerprint in the description
    const { data: existingTasks, error: tErr } = await supabase
      .from("tasks")
      .select("description")
      .eq("user_id", userId)
      .gte("created_at", `${todayStr}T00:00:00.000Z`)
      .lte("created_at", `${todayStr}T23:59:59.999Z`);
    if (tErr) throw tErr;

    // Build a set of weekly_task ids already present today
    const syncedIds = new Set<string>();
    for (const t of existingTasks ?? []) {
      const match = t.description?.match(/\[id:([^\]]+)\]/);
      if (match) syncedIds.add(match[1]);
    }

    // 4. Insert only truly missing rituals
    const toInsert = todayRituals
      .filter((w: Weekly) => !syncedIds.has(w.id))
      .map((w: Weekly) => ({
        user_id: userId,
        title: w.title,
        // Fingerprint stored here ↓
        description: `🔁 Weekly ritual${w.category ? ` · ${w.category}` : ""} [id:${w.id}]`,
        priority: "medium",
        completed: false,
        progress: 0,
        due_date: null,
      }));

    if (toInsert.length === 0) { lastSyncedDate = todayStr; return 0; }

    const { error: iErr } = await supabase.from("tasks").insert(toInsert);
    if (iErr) throw iErr;

    lastSyncedDate = todayStr;
    return toInsert.length;
  } finally {
    syncInProgress = false;
  }
}

function WeeklyPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Weekly | null>(null);
  const [syncing, setSyncing] = useState(false);
  const autoSyncedRef = useRef(false); // extra guard against StrictMode double-fire

  const { data, isLoading } = useQuery({
    queryKey: ["weekly", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("weekly_tasks")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return (data ?? []) as Weekly[];
    },
    enabled: !!user,
  });

  // Auto-sync once per page-mount
  useEffect(() => {
    if (!user || autoSyncedRef.current) return;
    autoSyncedRef.current = true;

    syncWeeklyToTasks(user.id)
      .then((count) => {
        if (count > 0) {
          toast.success(`${count} ritual${count > 1 ? "s" : ""} added to today's tasks`);
          qc.invalidateQueries({ queryKey: ["tasks"] });
          qc.invalidateQueries({ queryKey: ["tasks-today"] });
        }
      })
      .catch((e) => console.error("Weekly auto-sync failed:", e));
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleManualSync = async () => {
    if (!user) return;
    setSyncing(true);
    try {
      // force=true bypasses the "already synced today" guard
      const count = await syncWeeklyToTasks(user.id, true);
      if (count > 0) {
        toast.success(`${count} ritual${count > 1 ? "s" : ""} added to today's tasks`);
        qc.invalidateQueries({ queryKey: ["tasks"] });
        qc.invalidateQueries({ queryKey: ["tasks-today"] });
      } else {
        toast.info("All today's rituals are already in your task list");
      }
    } catch {
      toast.error("Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const toggleActive = useMutation({
    mutationFn: async (w: Weekly) => {
      const { error } = await supabase
        .from("weekly_tasks")
        .update({ active: !w.active })
        .eq("id", w.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["weekly"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("weekly_tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["weekly"] });
      toast.success("Deleted");
    },
  });

  const jsDay = new Date().getDay();
  const todayIndex = jsDay === 0 ? 6 : jsDay - 1;

  return (
    <>
      <PageHeader
        title="Weekly Planner"
        subtitle="Recurring rituals that compound."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={handleManualSync}
              disabled={syncing}
              title="Sync today's rituals to tasks"
              className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium hover:bg-accent transition"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing…" : "Sync today"}
            </button>
            <button
              onClick={() => { setEditing(null); setOpen(true); }}
              className="inline-flex items-center gap-2 rounded-xl gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground glow"
            >
              <Plus className="h-4 w-4" /> New ritual
            </button>
          </div>
        }
      />

      {isLoading ? (
        <SkeletonList />
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="No weekly rituals"
          desc="Add recurring tasks for the weekdays they matter on."
          cta="Add ritual"
          onClick={() => { setEditing(null); setOpen(true); }}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.map((w) => (
            <div key={w.id} className="glass group rounded-2xl p-5 animate-fade-in">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <span className="mt-1.5 h-3 w-3 rounded-full" style={{ background: w.color }} />
                  <div>
                    <div className={`text-sm font-medium ${!w.active ? "text-muted-foreground" : ""}`}>
                      {w.title}
                    </div>
                    {w.category && (
                      <div className="text-xs text-muted-foreground">{w.category}</div>
                    )}
                    {w.active && w.weekdays.includes(todayIndex) && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
                        ✓ Runs today
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                  <button
                    onClick={() => { setEditing(w); setOpen(true); }}
                    className="rounded-lg p-2 hover:bg-accent"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => remove.mutate(w.id)}
                    className="rounded-lg p-2 text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {DAYS.map((d, i) => {
                  const on = w.weekdays.includes(i);
                  const isToday = i === todayIndex;
                  return (
                    <span
                      key={d}
                      className={`grid h-7 w-7 place-items-center rounded-lg text-[10px] font-semibold
                        ${on ? "gradient-primary text-primary-foreground" : "bg-muted text-muted-foreground"}
                        ${isToday ? "ring-2 ring-offset-1 ring-offset-background ring-primary" : ""}
                      `}
                    >
                      {d[0]}
                    </span>
                  );
                })}
              </div>

              <label className="mt-4 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{w.active ? "Active" : "Paused"}</span>
                <input
                  type="checkbox"
                  checked={w.active}
                  onChange={() => toggleActive.mutate(w)}
                  className="h-4 w-7 cursor-pointer appearance-none rounded-full bg-muted transition checked:bg-primary"
                />
              </label>
            </div>
          ))}
        </div>
      )}

      {open && (
        <WeeklyDialog
          item={editing}
          onClose={() => setOpen(false)}
          onSaved={async () => {
            setOpen(false);
            qc.invalidateQueries({ queryKey: ["weekly"] });
            if (user) {
              try {
                const count = await syncWeeklyToTasks(user.id, true);
                if (count > 0) {
                  toast.success(`${count} ritual${count > 1 ? "s" : ""} added to today's tasks`);
                  qc.invalidateQueries({ queryKey: ["tasks"] });
                  qc.invalidateQueries({ queryKey: ["tasks-today"] });
                }
              } catch { /* silent */ }
            }
          }}
        />
      )}
    </>
  );
}

function WeeklyDialog({
  item,
  onClose,
  onSaved,
}: {
  item: Weekly | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const [title, setTitle] = useState(item?.title ?? "");
  const [category, setCategory] = useState(item?.category ?? "");
  const [color, setColor] = useState(item?.color ?? "#8b5cf6");
  const [weekdays, setWeekdays] = useState<number[]>(item?.weekdays ?? []);
  const [busy, setBusy] = useState(false);

  const toggleDay = (i: number) =>
    setWeekdays((w) => (w.includes(i) ? w.filter((x) => x !== i) : [...w, i].sort()));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (weekdays.length === 0) { toast.error("Pick at least one weekday"); return; }
    setBusy(true);
    try {
      const payload = { user_id: user!.id, title, category: category || null, color, weekdays };
      const op = item
        ? supabase.from("weekly_tasks").update(payload).eq("id", item.id)
        : supabase.from("weekly_tasks").insert(payload);
      const { error } = await op;
      if (error) throw error;
      toast.success(item ? "Ritual updated" : "Ritual created");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog onClose={onClose} title={item ? "Edit ritual" : "New ritual"}>
      <form onSubmit={save} className="space-y-3">
        <Input label="Title" required value={title} onChange={setTitle} />
        <Input label="Category (optional)" value={category} onChange={setCategory} />
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Weekdays <span className="text-destructive">*</span>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((d, i) => (
              <button
                key={d}
                type="button"
                onClick={() => toggleDay(i)}
                className={`grid h-9 w-9 place-items-center rounded-lg text-xs font-semibold transition ${
                  weekdays.includes(i)
                    ? "gradient-primary text-primary-foreground"
                    : "glass text-muted-foreground"
                }`}
              >
                {d[0]}
              </button>
            ))}
          </div>
          {weekdays.length === 0 && (
            <p className="mt-1 text-[10px] text-destructive">Select at least one day</p>
          )}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Color</label>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`h-8 w-8 rounded-lg transition ${
                  color === c ? "ring-2 ring-offset-2 ring-offset-background ring-foreground" : ""
                }`}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm hover:bg-accent">
            Cancel
          </button>
          <button disabled={busy} className="rounded-xl gradient-primary px-5 py-2 text-sm font-medium text-primary-foreground glow">
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

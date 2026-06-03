import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";
import { Plus, Trash2, Edit3, CheckCircle2, Circle, Calendar, Flag, RefreshCw } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/AppShell";
import { toast } from "sonner";

type Priority = "low" | "medium" | "high";
interface Task {
  id: string;
  title: string;
  description: string | null;
  priority: Priority;
  due_date: string | null;
  completed: boolean;
  progress: number;
}

export const Route = createFileRoute("/_authenticated/tasks")({
  head: () => ({ meta: [{ title: "Today's Tasks — LifeTrack Pro" }] }),
  component: TasksPage,
});

/** Returns true if this task was auto-generated from a weekly ritual */
function isRitualTask(task: Task) {
  return (task.description?.includes("[id:") && task.description?.startsWith("🔁 Weekly ritual")) ?? false;
}

function TasksPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [filter, setFilter] = useState<"all" | "rituals" | "manual">("all");
  // One-time dedup: removes old ritual tasks without [id:] fingerprint (pre-fix duplicates)
  const dedupRanRef = useRef(false);
  useEffect(() => {
    if (!user || dedupRanRef.current) return;
    dedupRanRef.current = true;
    const todayStr = new Date().toISOString().slice(0, 10);
    supabase
      .from("tasks")
      .select("id, description, title")
      .eq("user_id", user.id)
      .like("description", "🔁 Weekly ritual%")
      .gte("created_at", `${todayStr}T00:00:00.000Z`)
      .lte("created_at", `${todayStr}T23:59:59.999Z`)
      .then(({ data }) => {
        if (!data || data.length === 0) return;
        // Keep tasks WITH [id:] fingerprint; delete duplicates WITHOUT it
        const withFp = new Set(
          data.filter((t) => t.description?.includes("[id:")).map((t) => t.title.trim().toLowerCase())
        );
        const toDelete = data
          .filter((t) => !t.description?.includes("[id:") && withFp.has(t.title.trim().toLowerCase()))
          .map((t) => t.id);
        if (toDelete.length === 0) return;
        supabase.from("tasks").delete().in("id", toDelete).then(() => {
          qc.invalidateQueries({ queryKey: ["tasks"] });
        });
      });
  }, [user?.id]); // eslint-disable-line


  const { data: tasks, isLoading } = useQuery({
    queryKey: ["tasks", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("user_id", user!.id)
        .order("completed")
        .order("priority", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Task[];
    },
    enabled: !!user,
  });

  const toggle = useMutation({
    mutationFn: async (t: Task) => {
      const { error } = await supabase
        .from("tasks")
        .update({
          completed: !t.completed,
          completed_at: !t.completed ? new Date().toISOString() : null,
          progress: !t.completed ? 100 : t.progress,
        })
        .eq("id", t.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      toast.success("Task deleted");
    },
  });

  const filteredTasks = (tasks ?? []).filter((t) => {
    if (filter === "rituals") return isRitualTask(t);
    if (filter === "manual") return !isRitualTask(t);
    return true;
  });

  const ritualCount = (tasks ?? []).filter(isRitualTask).length;
  const manualCount = (tasks ?? []).filter((t) => !isRitualTask(t)).length;

  return (
    <>
      <PageHeader
        title="Today's Tasks"
        subtitle="Stay focused. One thing at a time."
        actions={
          <button
            onClick={() => { setEditing(null); setOpen(true); }}
            className="inline-flex items-center gap-2 rounded-xl gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground glow"
          >
            <Plus className="h-4 w-4" /> New task
          </button>
        }
      />

      {/* Filter tabs */}
      {tasks && tasks.length > 0 && (
        <div className="mb-3 flex gap-2 text-xs">
          {(["all", "rituals", "manual"] as const).map((f) => {
            const labels = {
              all: `All (${tasks.length})`,
              rituals: `🔁 Rituals (${ritualCount})`,
              manual: `Manual (${manualCount})`,
            };
            return (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-xl px-3 py-1.5 font-medium transition ${
                  filter === f
                    ? "gradient-primary text-primary-foreground"
                    : "glass text-muted-foreground hover:bg-accent"
                }`}
              >
                {labels[f]}
              </button>
            );
          })}
        </div>
      )}

      {isLoading ? (
        <SkeletonList />
      ) : !tasks || tasks.length === 0 ? (
        <EmptyState
          title="No tasks yet"
          desc="Add your first task, or create weekly rituals to auto-populate your day."
          cta="Add task"
          onClick={() => { setEditing(null); setOpen(true); }}
        />
      ) : filteredTasks.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-sm text-muted-foreground">
          No {filter} tasks found.
        </div>
      ) : (
        <ul className="space-y-2">
          {filteredTasks.map((t) => (
            <li
              key={t.id}
              className={`glass group rounded-2xl p-4 transition hover:bg-accent/40 animate-fade-in ${
                isRitualTask(t) ? "border-l-2" : ""
              }`}
              style={isRitualTask(t) ? { borderLeftColor: "#8b5cf6" } : {}}
            >
              <div className="flex items-start gap-3">
                <button onClick={() => toggle.mutate(t)} className="mt-0.5 shrink-0">
                  {t.completed ? (
                    <CheckCircle2 className="h-5 w-5 text-success" />
                  ) : (
                    <Circle className="h-5 w-5 text-muted-foreground hover:text-primary-glow" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-sm font-medium ${t.completed ? "line-through text-muted-foreground" : ""}`}>
                      {t.title}
                    </span>
                    {isRitualTask(t) && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-400">
                        <RefreshCw className="h-2.5 w-2.5" /> ritual
                      </span>
                    )}
                  </div>
                  {t.description && (
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {t.description.replace(/\s*\[id:[^\]]+\]/, "")}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <PriorityBadge p={t.priority} />
                    {t.due_date && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-accent/60 px-2 py-0.5 text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        {format(new Date(t.due_date), "MMM d, HH:mm")}
                      </span>
                    )}
                    {!t.completed && t.progress > 0 && (
                      <span className="inline-flex items-center gap-2 rounded-md bg-accent/60 px-2 py-0.5">
                        <div className="h-1 w-16 overflow-hidden rounded-full bg-muted">
                          <div className="h-full gradient-primary" style={{ width: `${t.progress}%` }} />
                        </div>
                        {t.progress}%
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100">
                  <button
                    onClick={() => { setEditing(t); setOpen(true); }}
                    className="rounded-lg p-2 hover:bg-accent"
                    aria-label="Edit"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => remove.mutate(t.id)}
                    className="rounded-lg p-2 text-destructive hover:bg-destructive/10"
                    aria-label="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <TaskDialog
          task={editing}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            qc.invalidateQueries({ queryKey: ["tasks"] });
          }}
        />
      )}
    </>
  );
}

function PriorityBadge({ p }: { p: Priority }) {
  const map = {
    high: "bg-destructive/15 text-destructive",
    medium: "bg-warning/15 text-warning",
    low: "bg-success/15 text-success",
  } as const;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs ${map[p]}`}>
      <Flag className="h-3 w-3" />
      {p}
    </span>
  );
}

function TaskDialog({ task, onClose, onSaved }: { task: Task | null; onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "medium");
  const [dueDate, setDueDate] = useState(task?.due_date ? task.due_date.slice(0, 16) : "");
  const [progress, setProgress] = useState(task?.progress ?? 0);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        user_id: user!.id,
        title,
        description: description || null,
        priority,
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
        progress,
      };
      if (task) {
        const { error } = await supabase.from("tasks").update(payload).eq("id", task.id);
        if (error) throw error;
        toast.success("Task updated");
      } else {
        const { error } = await supabase.from("tasks").insert(payload);
        if (error) throw error;
        toast.success("Task created");
      }
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog onClose={onClose} title={task ? "Edit task" : "New task"}>
      <form onSubmit={save} className="space-y-3">
        <Input label="Title" required value={title} onChange={setTitle} />
        <TextArea label="Description" value={description} onChange={setDescription} />
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Priority"
            value={priority}
            onChange={(v) => setPriority(v as Priority)}
            options={[
              { value: "low", label: "Low" },
              { value: "medium", label: "Medium" },
              { value: "high", label: "High" },
            ]}
          />
          <Input label="Due date" type="datetime-local" value={dueDate} onChange={setDueDate} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">
            Progress: {progress}%
          </label>
          <input
            type="range"
            min={0}
            max={100}
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            className="w-full accent-primary"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm hover:bg-accent">
            Cancel
          </button>
          <button
            disabled={busy}
            className="rounded-xl gradient-primary px-5 py-2 text-sm font-medium text-primary-foreground glow"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

// ----- Shared bits used across pages -----
export function Dialog({
  children,
  onClose,
  title,
}: {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-background/70 p-0 backdrop-blur-md sm:items-center sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-strong w-full max-w-md rounded-t-3xl p-6 sm:rounded-3xl animate-scale-in"
      >
        <h3 className="mb-4 text-lg font-semibold">{title}</h3>
        {children}
      </div>
    </div>
  );
}

export function Input({
  label,
  type = "text",
  ...rest
}: {
  label: string;
  type?: string;
  required?: boolean;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">{label}</label>
      <input
        type={type}
        required={rest.required}
        value={rest.value}
        onChange={(e) => rest.onChange(e.target.value)}
        className="glass w-full rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
      />
    </div>
  );
}

export function TextArea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">{label}</label>
      <textarea
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="glass w-full resize-none rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
      />
    </div>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="glass w-full rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-popover">
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function EmptyState({
  title,
  desc,
  cta,
  onClick,
}: {
  title: string;
  desc: string;
  cta: string;
  onClick: () => void;
}) {
  return (
    <div className="glass rounded-3xl p-12 text-center animate-fade-in">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl gradient-primary glow">
        <Plus className="h-6 w-6 text-primary-foreground" />
      </div>
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">{desc}</p>
      <button
        onClick={onClick}
        className="mt-5 rounded-xl gradient-primary px-5 py-2.5 text-sm font-medium text-primary-foreground glow"
      >
        {cta}
      </button>
    </div>
  );
}

export function SkeletonList() {
  return (
    <ul className="space-y-2">
      {[...Array(4)].map((_, i) => (
        <li key={i} className="glass h-16 animate-pulse rounded-2xl" />
      ))}
    </ul>
  );
}

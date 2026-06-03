import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Download, Moon, Sun, Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { PageHeader } from "@/components/AppShell";
import { Input } from "./tasks";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — LifeTrack Pro" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("id", user!.id).single();
      return data;
    },
    enabled: !!user,
  });

  const { data: notif } = useQuery({
    queryKey: ["notif", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("notification_settings").select("*").eq("user_id", user!.id).single();
      return data;
    },
    enabled: !!user,
  });

  const [name, setName] = useState("");
  const [time, setTime] = useState("09:00");
  const [enabled, setEnabled] = useState(true);
  const [taskReminders, setTaskReminders] = useState(true);
  const [habitReminders, setHabitReminders] = useState(true);

  useEffect(() => { if (profile) setName(profile.display_name ?? ""); }, [profile]);
  useEffect(() => {
    if (notif) {
      setTime(notif.daily_reminder_time?.slice(0, 5) ?? "09:00");
      setEnabled(notif.enabled);
      setTaskReminders(notif.task_reminders);
      setHabitReminders(notif.habit_reminders);
    }
  }, [notif]);

  const saveProfile = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("profiles").update({ display_name: name }).eq("id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Profile saved");
    },
  });

  const saveNotif = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("notification_settings")
        .update({ enabled, daily_reminder_time: time, task_reminders: taskReminders, habit_reminders: habitReminders })
        .eq("user_id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notif"] });
      toast.success("Notifications updated");
    },
  });

  const exportData = async () => {
    const [tasks, habits, streaks, weekly, logs, milestones] = await Promise.all([
      supabase.from("tasks").select("*").eq("user_id", user!.id),
      supabase.from("habits").select("*").eq("user_id", user!.id),
      supabase.from("streaks").select("*").eq("user_id", user!.id),
      supabase.from("weekly_tasks").select("*").eq("user_id", user!.id),
      supabase.from("habit_logs").select("*").eq("user_id", user!.id),
      supabase.from("milestones").select("*").eq("user_id", user!.id),
    ]);
    const payload = {
      exported_at: new Date().toISOString(),
      profile,
      tasks: tasks.data,
      habits: habits.data,
      streaks: streaks.data,
      weekly_tasks: weekly.data,
      habit_logs: logs.data,
      milestones: milestones.data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lifetrack-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Export downloaded");
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Make LifeTrack yours." />

      <div className="space-y-6">
        <Section title="Profile">
          <Input label="Display name" value={name} onChange={setName} />
          <div className="text-xs text-muted-foreground">Email: {user?.email}</div>
          <button onClick={() => saveProfile.mutate()} className="rounded-xl gradient-primary px-5 py-2 text-sm font-medium text-primary-foreground glow">
            Save profile
          </button>
        </Section>

        <Section title="Appearance">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Theme</div>
              <div className="text-xs text-muted-foreground">Dark mode is recommended at night.</div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setTheme("dark")} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm transition ${theme === "dark" ? "gradient-primary text-primary-foreground glow" : "glass"}`}>
                <Moon className="h-4 w-4" /> Dark
              </button>
              <button onClick={() => setTheme("light")} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm transition ${theme === "light" ? "gradient-primary text-primary-foreground glow" : "glass"}`}>
                <Sun className="h-4 w-4" /> Light
              </button>
            </div>
          </div>
        </Section>

        <Section title="Notifications" icon={Bell}>
          <Toggle label="Enable notifications" value={enabled} onChange={setEnabled} />
          <Toggle label="Task reminders" value={taskReminders} onChange={setTaskReminders} />
          <Toggle label="Habit reminders" value={habitReminders} onChange={setHabitReminders} />
          <Input label="Daily reminder time" type="time" value={time} onChange={setTime} />
          <button onClick={() => saveNotif.mutate()} className="rounded-xl gradient-primary px-5 py-2 text-sm font-medium text-primary-foreground glow">
            Save notifications
          </button>
        </Section>

        <Section title="Data">
          <button onClick={exportData} className="inline-flex items-center gap-2 rounded-xl glass px-5 py-2 text-sm font-medium hover:bg-accent">
            <Download className="h-4 w-4" /> Export all data (JSON)
          </button>
        </Section>

        <Section title="Account">
          <button
            onClick={async () => { await signOut(); navigate({ to: "/" }); }}
            className="rounded-xl border border-destructive/40 px-5 py-2 text-sm font-medium text-destructive hover:bg-destructive/10"
          >
            Sign out
          </button>
        </Section>
      </div>
    </>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon?: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div className="glass rounded-2xl p-6 animate-fade-in">
      <h3 className="mb-4 flex items-center gap-2 text-base font-semibold">
        {Icon && <Icon className="h-4 w-4 text-primary-glow" />}
        {title}
      </h3>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between text-sm">
      <span>{label}</span>
      <button
        type="button"
        onClick={() => onChange(!value)}
        className={`relative h-6 w-11 rounded-full transition ${value ? "gradient-primary" : "bg-muted"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${value ? "left-5" : "left-0.5"}`} />
      </button>
    </label>
  );
}

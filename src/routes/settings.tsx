import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/arena/shell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Check, Volume2, Vibrate, Bell, ChevronLeft, Save } from "lucide-react";
import { toast } from "sonner";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/settings")({
  head: () =>
    pageHead(
      "Player settings",
      "Make Teen Patti Arena yours with local color themes, sound and vibration preferences.",
    ),
  component: SettingsPage,
});

const THEMES = [
  ["red", "RED INFERNO"],
  ["blue", "CYBER BLUE"],
  ["gold", "GOLDEN ROYALE"],
  ["green", "EMERALD GREEN"],
] as const;

function SettingsPage() {
  const [theme, setTheme] = useState("red");
  const [sound, setSound] = useState(false);
  const [vibration, setVibration] = useState(false);
  const [tabAlerts, setTabAlerts] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  useEffect(() => {
    const initialTheme = localStorage.getItem("arena-theme") ?? "red";
    const initialSound = localStorage.getItem("arena-sound") === "true";
    const initialVibration = localStorage.getItem("arena-vibration") === "true";
    const initialAlerts = localStorage.getItem("arena-tab-alerts") === "true";
    setTheme(initialTheme);
    setSound(initialSound);
    setVibration(initialVibration);
    setTabAlerts(initialAlerts);
    document.documentElement.dataset["theme"] = initialTheme;
    setSavedSnapshot(
      JSON.stringify({
        theme: initialTheme,
        sound: initialSound,
        vibration: initialVibration,
        tabAlerts: initialAlerts,
      }),
    );
  }, []);
  const currentSnapshot = JSON.stringify({ theme, sound, vibration, tabAlerts });
  const hasChanges = savedSnapshot !== "" && currentSnapshot !== savedSnapshot;
  const saveSettings = () => {
    localStorage.setItem("arena-theme", theme);
    localStorage.setItem("arena-sound", String(sound));
    localStorage.setItem("arena-vibration", String(vibration));
    localStorage.setItem("arena-tab-alerts", String(tabAlerts));
    document.documentElement.dataset["theme"] = theme;
    setSavedSnapshot(currentSnapshot);
    toast.success("Settings saved!", { id: "settings-saved" });
  };
  return (
    <Shell>
      <main className="container-arena page max-w-2xl">
        <Button variant="outline" size="icon" className="back-btn mb-3" asChild>
          <a href="/" aria-label="Back">
            <ChevronLeft size={18} />
          </a>
        </Button>
        <h1 className="page-title">PLAYER SETTINGS</h1>
        <p className="page-subtitle">Customize your arena theme and preferences, then save.</p>
        <section className="form-section">
          <h2>ARENA THEME</h2>
          <div className="theme-options">
            {THEMES.map(([id, label]) => (
              <Button
                key={id}
                variant={theme === id ? "default" : "outline"}
                onClick={() => {
                  setTheme(id);
                  document.documentElement.dataset["theme"] = id;
                }}
              >
                <span className={`swatch ${id}`} />
                {label}
                {theme === id && <Check />}
              </Button>
            ))}
          </div>
        </section>
        <section className="form-section">
          <h2>FEEL THE GAME</h2>
          <div className="switch-row">
            <span>
              <Volume2 size={16} className="inline mr-2" />
              Sound effects
            </span>
            <div className="switch-control">
              <span className={`switch-state ${sound ? "is-on" : ""}`}>{sound ? "ON" : "OFF"}</span>
              <Switch
                aria-label="Sound effects"
                checked={sound}
                onCheckedChange={(v) => {
                  setSound(v);
                  if (v) {
                    const ctx = new AudioContext();
                    const oscillator = ctx.createOscillator();
                    const gain = ctx.createGain();
                    oscillator.connect(gain);
                    gain.connect(ctx.destination);
                    oscillator.frequency.value = 600;
                    gain.gain.value = 0.04;
                    oscillator.start();
                    oscillator.stop(ctx.currentTime + 0.12);
                    oscillator.onended = () => void ctx.close();
                  }
                }}
              />
            </div>
          </div>
          <div className="switch-row">
            <span>
              <Vibrate size={16} className="inline mr-2" />
              Vibration
            </span>
            <div className="switch-control">
              <span className={`switch-state ${vibration ? "is-on" : ""}`}>
                {vibration ? "ON" : "OFF"}
              </span>
              <Switch
                aria-label="Vibration"
                checked={vibration}
                onCheckedChange={(v) => {
                  setVibration(v);
                  if (v) navigator.vibrate?.(60);
                }}
              />
            </div>
          </div>
          <div className="switch-row">
            <span>
              <Bell size={16} className="inline mr-2" />
              Background tab alerts
              <small>
                Notify if it becomes your chance or a winner is announced while minimized.
              </small>
            </span>
            <div className="switch-control">
              <span className={`switch-state ${tabAlerts ? "is-on" : ""}`}>
                {tabAlerts ? "ON" : "OFF"}
              </span>
              <Switch
                aria-label="Background tab alerts"
                checked={tabAlerts}
                onCheckedChange={async (v) => {
                  if (!v) {
                    setTabAlerts(false);
                    return;
                  }
                  if (
                    typeof Notification !== "undefined" &&
                    Notification.permission === "default"
                  ) {
                    const res = await Notification.requestPermission().catch(() => "denied");
                    if (res !== "granted") {
                      setTabAlerts(false);
                      return;
                    }
                  }
                  setTabAlerts(true);
                }}
              />
            </div>
          </div>
        </section>
        <Button className="w-full hero-button mt-4" onClick={saveSettings}>
          <Save size={16} />
          {hasChanges ? "SAVE SETTINGS" : "SAVED"}
        </Button>
      </main>
    </Shell>
  );
}

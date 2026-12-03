import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/arena/shell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Check, Volume2, Vibrate } from "lucide-react";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/settings")({
  head: () =>
    pageHead(
      "Player settings",
      "Make Teen Patti Arena yours with local color themes, sound and vibration preferences.",
    ),
  component: SettingsPage,
});
function SettingsPage() {
  const [theme, setTheme] = useState("red");
  const [sound, setSound] = useState(false);
  const [vibration, setVibration] = useState(false);
  useEffect(() => {
    setTheme(localStorage.getItem("arena-theme") ?? "red");
    setSound(localStorage.getItem("arena-sound") === "true");
    setVibration(localStorage.getItem("arena-vibration") === "true");
  }, []);
  return (
    <Shell>
      <main className="container-arena page max-w-2xl">
        <div className="eyebrow">YOUR ARENA. YOUR STYLE.</div>
        <h1 className="page-title">PLAYER SETTINGS</h1>
        <p className="page-subtitle">Just for you. Your friends’ settings stay their own.</p>
        <section className="form-section">
          <h2>ARENA THEME</h2>
          <div className="theme-options">
            {[
              ["red", "RED INFERNO"],
              ["blue", "CYBER BLUE"],
              ["gold", "GOLDEN ROYALE"],
            ].map(([id, label]) => (
              <Button
                key={id}
                variant={theme === id ? "default" : "outline"}
                onClick={() => {
                  if (!id) return;
                  setTheme(id);
                  localStorage.setItem("arena-theme", id);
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
            <Switch
              aria-label="Sound effects"
              checked={sound}
              onCheckedChange={(v) => {
                setSound(v);
                localStorage.setItem("arena-sound", String(v));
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
          <div className="switch-row">
            <span>
              <Vibrate size={16} className="inline mr-2" />
              Vibration
            </span>
            <Switch
              aria-label="Vibration"
              checked={vibration}
              onCheckedChange={(v) => {
                setVibration(v);
                localStorage.setItem("arena-vibration", String(v));
                if (v) navigator.vibrate?.(60);
              }}
            />
          </div>
        </section>
      </main>
    </Shell>
  );
}

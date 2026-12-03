import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/arena/shell";
import { Button } from "@/components/ui/button";
import { Download, Smartphone, Check, Share2, Plus, ChevronLeft } from "lucide-react";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/install")({
  head: () =>
    pageHead(
      "Install app",
      "Add Teen Patti Arena to your home screen for your next game night. Rules remain available offline after visiting.",
    ),
  component: Install,
});
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
function Install() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const handle = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallEvent);
    };
    const done = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", handle);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", handle);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  return (
    <Shell>
      <main className="container-arena page max-w-2xl">
        <Button variant="outline" size="icon" className="back-btn mb-3" asChild>
          <a href="/" aria-label="Back">
            <ChevronLeft size={18} />
          </a>
        </Button>
        <h1 className="page-title">INSTALL APP</h1>
        <p className="page-subtitle">Add Teen Patti Arena to your home screen.</p>
        <div className="brand-mark mx-auto my-8 w-24 h-24 text-6xl">♠</div>
        <Button
          className="w-full hero-button"
          disabled={!prompt || installed}
          onClick={async () => {
            if (!prompt) return;
            await prompt.prompt();
            const choice = await prompt.userChoice;
            if (choice.outcome === "accepted") setInstalled(true);
            setPrompt(null);
          }}
        >
          {installed ? (
            <>
              <Check /> APP INSTALLED
            </>
          ) : (
            <>
              <Download /> INSTALL APP
            </>
          )}
        </Button>
        <section className="form-section mt-8">
          <h2>
            <Smartphone size={22} className="inline mr-2" />
            ANDROID CHROME
          </h2>
          <p className="page-subtitle">
            Open the published arena in Chrome. Tap the browser’s menu, then “Add to Home screen” or
            “Install app”.
          </p>
          <h2>
            <Share2 size={22} className="inline mr-2" />
            IPHONE SAFARI
          </h2>
          <p className="page-subtitle">
            Open the published arena in Safari. Tap Share, then{" "}
            <Plus size={14} className="inline" /> “Add to Home Screen”.
          </p>
          <div className="notice">
            Multiplayer needs a live connection. Visited rules are available offline in the
            published app; offline support is disabled in the editor preview.
          </div>
        </section>
      </main>
    </Shell>
  );
}

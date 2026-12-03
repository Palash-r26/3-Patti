import { createFileRoute } from "@tanstack/react-router";
import { WifiOff, BookOpen } from "lucide-react";
import { Shell } from "@/components/arena/shell";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/offline")({
  head: () => pageHead("Offline", "Play Offline Center Table or reconnect to your live Arena."),
  component: () => (
    <Shell>
      <main className="container-arena page">
        <h1 className="page-title">THE ARENA WILL WAIT.</h1>
        <p className="page-subtitle">
          No internet? Launch a 1-device Center Table offline or reconnect anytime to resume online
          rooms.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button className="rules-cta-btn" asChild>
            <a href="/offline-table">
              <WifiOff size={15} /> Open Offline Table
            </a>
          </Button>
          <Button variant="outline" asChild>
            <a href="/">Try online again</a>
          </Button>
          <Button variant="outline" asChild>
            <a href="/rules">
              <BookOpen size={15} /> Read rules
            </a>
          </Button>
        </div>
      </main>
    </Shell>
  ),
});

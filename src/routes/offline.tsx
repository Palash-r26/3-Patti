import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/arena/shell";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/offline")({
  head: () => pageHead("Offline", "Reconnect to return to your live Teen Patti Arena."),
  component: () => (
    <Shell>
      <main className="container-arena page">
        <h1 className="page-title">THE ARENA WILL WAIT.</h1>
        <p className="page-subtitle">
          Reconnect to resume your game. Your chips and seat are saved.
        </p>
        <Button asChild>
          <a href="/">Try again</a>
        </Button>
        <Button variant="outline" asChild>
          <a href="/rules">Read rules</a>
        </Button>
      </main>
    </Shell>
  ),
});

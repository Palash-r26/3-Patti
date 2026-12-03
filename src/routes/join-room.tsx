import { createFileRoute } from "@tanstack/react-router";
import { EntryForm } from "@/components/arena/entry-form";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/join-room")({
  head: () =>
    pageHead(
      "Join room",
      "Join your friends’ Teen Patti Arena with a room code and display name. No account needed.",
    ),
  component: () => <EntryForm mode="join" />,
});

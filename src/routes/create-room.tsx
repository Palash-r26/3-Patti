import { createFileRoute } from "@tanstack/react-router";
import { EntryForm } from "@/components/arena/entry-form";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/create-room")({
  head: () =>
    pageHead(
      "Create room",
      "Create a private physical-card Teen Patti game with your house rules and virtual chips.",
    ),
  component: () => <EntryForm mode="create" />,
});

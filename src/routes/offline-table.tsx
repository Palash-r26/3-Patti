import { createFileRoute } from "@tanstack/react-router";
import { OfflineTable } from "@/components/arena/offline-table";
import { pageHead } from "@/game/shared";

export const Route = createFileRoute("/offline-table")({
  head: () =>
    pageHead(
      "Offline Center Table",
      "Run a physical-card Teen Patti pot and turns offline on one shared device in the center of the table.",
    ),
  component: () => <OfflineTable />,
});

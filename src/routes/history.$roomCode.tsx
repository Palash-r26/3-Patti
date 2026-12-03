import { createFileRoute } from "@tanstack/react-router";
import { RoomScreen } from "@/components/arena/room-screen";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/history/$roomCode")({
  head: () =>
    pageHead(
      "Game history",
      "Review your Teen Patti Arena rounds, winners and recorded betting actions.",
    ),
  component: Page,
});
function Page() {
  const { roomCode } = Route.useParams();
  return <RoomScreen key={roomCode} code={roomCode} view="history" />;
}

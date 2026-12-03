import { createFileRoute } from "@tanstack/react-router";
import { RoomScreen } from "@/components/arena/room-screen";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/game/$roomCode")({
  head: () =>
    pageHead(
      "Live arena",
      "Your physical-card Teen Patti arena. Track bets, turns, virtual chips and the pot with friends.",
    ),
  component: Page,
});
function Page() {
  const { roomCode } = Route.useParams();
  return <RoomScreen key={roomCode} code={roomCode} view="game" />;
}

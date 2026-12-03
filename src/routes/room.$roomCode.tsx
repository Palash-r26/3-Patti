import { createFileRoute } from "@tanstack/react-router";
import { RoomScreen } from "@/components/arena/room-screen";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/room/$roomCode")({
  head: () =>
    pageHead(
      "Room lobby",
      "Gather your friends, share your private arena code and get ready for Teen Patti.",
    ),
  component: Page,
});
function Page() {
  const { roomCode } = Route.useParams();
  return <RoomScreen key={roomCode} code={roomCode} view="lobby" />;
}

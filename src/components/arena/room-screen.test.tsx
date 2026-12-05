import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaults, entrySchema, getRoomRedirect, type State } from "@/game/shared";

const { useRoomMock, useRoomHistoryMock } = vi.hoisted(() => ({
  useRoomMock: vi.fn(),
  useRoomHistoryMock: vi.fn(),
}));

vi.mock("@/game/use-room", () => ({
  useRoom: useRoomMock,
  useRoomHistory: useRoomHistoryMock,
}));

import { RoomScreen } from "./room-screen";

function makeState(status: State["status"]): State {
  return {
    code: "ABCDEF",
    name: "Test Arena",
    host: "p1",
    settings: defaults,
    players: [
      {
        id: "p1",
        name: "Host",
        balance: 5000,
        ready: false,
        seen: false,
        status: "ACTIVE",
        contribution: 0,
        removed: false,
        joined: 1000,
        lastSeen: 1000,
      },
    ],
    status,
    round: 1,
    pot: 0,
    stake: 10,
    turn: "",
    turnNumber: 0,
    deadline: 0,
    started: 0,
    paused: false,
    proposal: null,
    showRequester: null,
    sideshow: null,
    events: [],
    results: [],
    undo: null,
    sequence: 5,
  };
}

describe("RoomScreen lobby/game redirects", () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    useRoomMock.mockReset();
    useRoomHistoryMock.mockReset();
    useRoomHistoryMock.mockReturnValue(null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("computes expected redirect paths for lobby and game views", () => {
    expect(getRoomRedirect("lobby", "ACTIVE", "ABCDEF")).toBe("/game/ABCDEF");
    expect(getRoomRedirect("game", "LOBBY", "ABCDEF")).toBe("/room/ABCDEF");
    expect(getRoomRedirect("game", "ACTIVE", "ABCDEF")).toBeNull();
    expect(getRoomRedirect("history", "LOBBY", "ABCDEF")).toBeNull();
  });

  it("redirects all players from /game/CODE to /room/CODE when status returns to LOBBY", () => {
    const replaceMock = vi.fn();
    vi.stubGlobal("location", { ...window.location, replace: replaceMock });

    useRoomMock.mockReturnValue({
      state: makeState("LOBBY"),
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      send: vi.fn(),
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    let root!: Root;
    act(() => {
      root = createRoot(container);
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });

    expect(replaceMock).toHaveBeenCalledWith("/room/ABCDEF");

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders table artwork image, hides action buttons during other players' turns, shows them on your turn with Chaal dropdown, and limits Announce Winner to host", () => {
    const state = makeState("ACTIVE");
    state.pot = 20;
    state.stake = 10;
    state.turn = "p2";
    state.players = [
      {
        id: "p1",
        name: "Host",
        balance: 4990,
        ready: true,
        seen: false,
        status: "ACTIVE",
        contribution: 10,
        removed: false,
        joined: 1000,
        lastSeen: Date.now(),
      },
      {
        id: "p2",
        name: "Riya",
        balance: 4990,
        ready: true,
        seen: true,
        status: "ACTIVE",
        contribution: 10,
        removed: false,
        joined: 1000,
        lastSeen: Date.now(),
      },
      {
        id: "p3",
        name: "Kabir",
        balance: 4990,
        ready: true,
        seen: false,
        status: "FOLDED",
        contribution: 10,
        removed: false,
        joined: 1000,
        lastSeen: Date.now(),
      },
    ];

    useRoomMock.mockReturnValue({
      state,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    let root!: Root;
    act(() => {
      root = createRoot(container);
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });

    expect(container.querySelector(".arena-clock")).toBeNull();
    expect(container.querySelector(".pot-glass")).toBeNull();
    expect(container.querySelectorAll(".arena-status-row .arena-pill")).toHaveLength(2);
    const tableImg = container.querySelector("img.arena-table-art");
    expect(tableImg).toBeTruthy();
    expect(tableImg?.getAttribute("alt")).toContain("Teen Patti table");
    expect(container.querySelector(".turn-banner")?.textContent).toContain(
      "WAITING FOR RIYA’S ACTION",
    );
    expect(container.querySelector(".waiting-action-bar")?.textContent).toContain(
      "Waiting for Riya’s action",
    );
    // Turn action buttons must be hidden when another player is acting
    expect(container.querySelector(".arena-actions")).toBeNull();
    expect(container.textContent).not.toContain("CHAAL");
    expect(container.textContent).not.toContain("UNBLIND");
    expect(container.textContent).toContain("BLIND");
    expect(container.textContent).toContain("SEEN");
    expect(container.textContent).toContain("PACK");
    expect(container.textContent).toContain("Game History");
    expect(container.textContent).toContain("Leave Room");
    expect(container.querySelector('a[aria-label="Back"]')).toBeTruthy();
    expect(container.querySelectorAll(".seat-cards")).toHaveLength(0);
    expect(container.querySelectorAll(".mini-card")).toHaveLength(0);
    // Multi-color pot chips scale up as pot grows
    expect(container.querySelectorAll(".chip-pile")).toHaveLength(3);
    const bigPotState = { ...state, pot: 500 };
    useRoomMock.mockReturnValue({
      state: bigPotState,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    const bigChips = container.querySelectorAll(".chip-pile");
    expect(bigChips.length).toBeGreaterThan(4);
    expect(new Set(Array.from(bigChips).map((el) => el.className)).size).toBeGreaterThanOrEqual(5);
    // Seats render as circles with status pill above the orb; details appear inside click modal
    const seatCircles = container.querySelectorAll(".seat-circle");
    expect(seatCircles).toHaveLength(3);
    expect(container.querySelectorAll(".seat-status-pill")).toHaveLength(3);
    expect(container.textContent).not.toContain("₹4,990");
    const riyaCircle = Array.from(seatCircles).find((el) => el.textContent?.includes("Riya"));
    expect(riyaCircle).toBeTruthy();
    act(() => {
      (riyaCircle as HTMLButtonElement).click();
    });
    expect(document.body.textContent).toContain("₹4,990");
    expect(document.body.textContent).toContain("Their Chance");
    const closeBtn = Array.from(document.body.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Close",
    );
    expect(closeBtn).toBeTruthy();
    act(() => {
      closeBtn!.click();
    });

    // Switch to player 1's chance -> action buttons become visible and Chaal dropdown works
    const myTurnState = { ...state, turn: "p1" };
    useRoomMock.mockReturnValue({
      state: myTurnState,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    expect(container.querySelector(".turn-banner")?.textContent).toContain("YOUR CHANCE");
    expect(container.querySelector(".arena-actions")).toBeTruthy();
    expect(container.textContent).not.toContain("Undo last action");
    expect(container.textContent).toContain("UNBLIND");
    const chaalButton = container.querySelector(".chaal-primary-btn") as HTMLButtonElement | null;
    expect(chaalButton).toBeTruthy();
    expect(chaalButton?.textContent).toContain("CHAAL");
    act(() => {
      chaalButton!.click();
    });
    expect(document.body.querySelector('select[aria-label="Select chaal amount"]')).toBeNull();
    const pills = Array.from(document.body.querySelectorAll(".chaal-chip-pill"));
    const directValues = pills
      .filter((b) => !b.classList.contains("chaal-base-pill") && b.textContent !== "Other")
      .map((b) => Number((b.textContent ?? "").replace(/[^0-9]/g, "")));
    expect(directValues).toEqual([
      10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 150, 200, 250, 300, 400, 500,
    ]);
    const otherPill = pills.find((b) => b.textContent === "Other") as HTMLButtonElement | undefined;
    expect(otherPill).toBeTruthy();
    // Clicking Other opens a numeric-only box with exact total and blocks > balance
    act(() => {
      otherPill!.click();
    });
    const customInput = document.body.querySelector(
      'input[aria-label="Custom chaal amount"]',
    ) as HTMLInputElement | null;
    expect(customInput).toBeTruthy();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(customInput, "100");
      customInput!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(document.body.textContent).toContain("Place Chaal ₹100");
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(customInput, "9999");
      customInput!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(document.body.textContent).toContain("Cannot exceed your balance");
    act(() => {
      otherPill!.click();
    });
    // Multi-selecting ₹200 and ₹90 sums ONLY selected chips (₹290), without adding Base ₹10
    const chip200 = pills.find((b) => b.textContent?.trim() === "₹200") as
      HTMLButtonElement | undefined;
    const chip90 = pills.find((b) => b.textContent?.trim() === "₹90") as
      HTMLButtonElement | undefined;
    expect(chip200).toBeTruthy();
    expect(chip90).toBeTruthy();
    act(() => {
      chip200!.click();
      chip90!.click();
    });
    expect(document.body.textContent).toContain("Place Chaal ₹290");

    // When stake is 200 (after P1 bet 200), P2 selecting ₹200 + ₹90 yields exact ₹290 (never adding Base 200)
    const closeChaalBtn = Array.from(document.body.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Cancel",
    );
    act(() => {
      closeChaalBtn?.click();
    });
    const raisedState = {
      ...state,
      stake: 200,
      turn: "p1",
    };
    useRoomMock.mockReturnValue({
      state: raisedState,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    const highChaalBtn = container.querySelector(".chaal-primary-btn") as HTMLButtonElement | null;
    act(() => {
      highChaalBtn!.click();
    });
    expect(document.body.textContent).toContain("Match ₹200");
    const modalPills = Array.from(document.body.querySelectorAll(".chaal-chip-pill"));
    const raised200 = modalPills.find((b) => b.textContent?.trim() === "₹200") as
      HTMLButtonElement | undefined;
    const raised90 = modalPills.find((b) => b.textContent?.trim() === "₹90") as
      HTMLButtonElement | undefined;
    act(() => {
      raised200!.click();
      raised90!.click();
    });
    expect(document.body.textContent).toContain("Place Chaal ₹290");

    // In REVIEW state, only host sees ANNOUNCE WINNER; non-host waits for host
    const reviewState = structuredClone(state);
    reviewState.status = "REVIEW";
    useRoomMock.mockReturnValue({
      state: reviewState,
      playerId: "p2",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    expect(container.textContent).toContain("Waiting for Host (Host) to announce");
    expect(container.textContent).not.toContain("PROPOSE WINNER");

    useRoomMock.mockReturnValue({
      state: reviewState,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    expect(container.textContent).toContain("ANNOUNCE WINNER");
    expect(container.textContent).toContain("TIE · SPLIT POT");

    // In COMPLETED result page, Correct winner button is removed cleanly
    const completedState = {
      ...structuredClone(state),
      status: "COMPLETED" as const,
      pot: 0,
      results: [
        {
          round: 1,
          winner: "p1",
          amount: 30,
          previous: 4990,
          balance: 5020,
          duration: 5000,
        },
      ],
    };
    useRoomMock.mockReturnValue({
      state: completedState,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    expect(container.querySelector(".brand-title")?.textContent).toBe("TEST ARENA");
    expect(container.textContent).toContain("HOST WINS");
    expect(container.textContent).toContain("NEXT ROUND");
    expect(container.textContent).not.toContain("Correct winner");

    // Tie split result page renders both tied winners and payouts
    const tieState = {
      ...structuredClone(state),
      status: "COMPLETED" as const,
      pot: 0,
      results: [
        {
          round: 1,
          winner: "p1",
          winners: ["p1", "p2"],
          payouts: { p1: 15, p2: 15 },
          amount: 30,
          previous: 4990,
          balance: 5005,
          duration: 5000,
        },
      ],
    };
    useRoomMock.mockReturnValue({
      state: tieState,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    expect(container.textContent).toContain("IT’S A TIE · POT SPLIT");
    expect(container.textContent).toContain("TIED · +₹15");

    expect(
      entrySchema.parse({
        mode: "create",
        name: "Host",
        actionId: "11111111-1111-4111-8111-111111111111",
      }).roomName,
    ).toBe("Patti House");

    // Lobby state renders Share & Invite card at top before Waiting for Players
    const lobbyState = {
      ...makeState("LOBBY"),
      players: [
        {
          id: "p1",
          name: "Host",
          balance: 5000,
          ready: true,
          seen: false,
          status: "ACTIVE" as const,
          contribution: 0,
          removed: false,
          joined: 1000,
          lastSeen: Date.now(),
        },
        {
          id: "p2",
          name: "Riya",
          balance: 5000,
          ready: false,
          seen: false,
          status: "ACTIVE" as const,
          contribution: 0,
          removed: false,
          joined: 1000,
          lastSeen: Date.now(),
        },
      ],
    };
    useRoomMock.mockReturnValue({
      state: lobbyState,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="lobby" />);
    });
    const lobbyHtml = container.innerHTML;
    expect(container.querySelector(".lobby-share-hero")).toBeTruthy();
    expect(container.querySelector(".lobby-waiting-card")).toBeTruthy();
    expect(container.textContent).toContain("SHARE & INVITE FRIENDS");
    expect(container.textContent).toContain("WAITING FOR PLAYERS");
    expect(lobbyHtml.indexOf("lobby-share-hero")).toBeLessThan(
      lobbyHtml.indexOf("lobby-waiting-card"),
    );

    // BOOTING phase opens Mandatory Base Boot modal
    const bootingSend = vi.fn().mockResolvedValue(true);
    const bootingState = {
      ...makeState("BOOTING"),
      players: state.players.map((p) => ({ ...p, bootPaid: false })),
    };
    useRoomMock.mockReturnValue({
      state: bootingState,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: bootingSend,
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    const bootDialog = document.body.querySelector('[role="dialog"]');
    expect(bootDialog).toBeTruthy();
    expect(bootDialog?.className).not.toContain("[&>button]:hidden");
    expect(document.body.textContent).toContain("MANDATORY BASE BOOT");
    const placeItHeroBtn = Array.from(bootDialog?.querySelectorAll("button") ?? []).find((b) =>
      b.textContent?.includes("PLACE IT · ₹10"),
    );
    const placeItRowBtn = Array.from(bootDialog?.querySelectorAll("button") ?? []).find((b) =>
      b.textContent?.includes("Place it · ₹10"),
    );
    expect(placeItHeroBtn).toBeTruthy();
    expect(placeItRowBtn).toBeTruthy();
    act(() => {
      placeItHeroBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(bootingSend).toHaveBeenCalledWith("boot");

    // In >3 player round after decline, SIDESHOW modal opens and disables rejected player
    const rechooseState = {
      ...makeState("ACTIVE"),
      turn: "p1",
      sideshowRechoose: true,
      sideshowDeclined: ["p2"],
      sideshowRequestsCount: 1,
      players: [
        { ...state.players[0]!, seen: true },
        { ...state.players[1]!, seen: false },
        { ...state.players[2]!, status: "ACTIVE" as const, seen: false },
        { ...state.players[2]!, id: "p4", name: "Neha", status: "ACTIVE" as const, seen: true },
      ],
    };
    useRoomMock.mockReturnValue({
      state: rechooseState,
      playerId: "p1",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    expect(document.body.textContent).toContain("REQUEST SIDESHOW");
    expect(document.body.textContent).toContain("5 further requests left");
    const select = document.body.querySelector(
      'select[aria-label="Sideshow target player"]',
    ) as HTMLSelectElement | null;
    expect(select).toBeTruthy();
    const rejectedOpt = Array.from(select!.options).find((o) => o.value === "p2");
    expect(rejectedOpt?.disabled).toBe(true);
    expect(rejectedOpt?.textContent).toContain("Rejected");

    // Loading state renders 3 center cards with revolving dashed ring
    useRoomMock.mockReturnValue({
      state: null,
      playerId: "",
      error: "",
      pending: false,
      connected: true,
      clockOffset: 0,
      send: vi.fn(),
    });
    act(() => {
      root.render(<RoomScreen code="ABCDEF" view="game" />);
    });
    expect(container.querySelector(".brand-title")?.textContent).toBe("PATTI HOUSE");
    expect(container.querySelector(".arena-loader")).toBeTruthy();
    expect(container.querySelector(".loader-orbit")).toBeTruthy();
    expect(container.querySelectorAll(".loader-card")).toHaveLength(3);
    expect(container.querySelector(".loader-progress-num")?.textContent).toMatch(/^\d+%$/);

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});

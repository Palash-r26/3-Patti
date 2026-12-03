import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaults, type State } from "./shared";

const { rpcMock, toastMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  toastMock: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => rpcMock,
  };
});

vi.mock("sonner", () => ({
  toast: toastMock,
}));

import { useRoom } from "./use-room";

function makeState(sequence = 1): State {
  return {
    code: "ABCDEF",
    name: "Test Arena",
    host: "p1",
    settings: defaults,
    players: [],
    status: "ACTIVE",
    round: 1,
    pot: 20,
    stake: 10,
    turn: "p1",
    turnNumber: 1,
    deadline: Date.now() + 60000,
    started: Date.now(),
    paused: false,
    proposal: null,
    showRequester: null,
    sideshow: null,
    events: [],
    results: [],
    undo: null,
    sequence,
  };
}

function mountUseRoom(code: string) {
  let latest!: ReturnType<typeof useRoom>;
  function Harness() {
    latest = useRoom(code);
    return null;
  }
  const container = document.createElement("div");
  document.body.appendChild(container);
  let root!: Root;
  act(() => {
    root = createRoot(container);
    root.render(<Harness />);
  });
  return {
    current: () => latest,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe("useRoom retry handling", () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    rpcMock.mockReset();
    toastMock.mockReset();
    toastMock.success.mockReset();
    toastMock.error.mockReset();
    localStorage.clear();
    localStorage.setItem("arena-session-ABCDEF", "t".repeat(64));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["NOT_YOUR_TURN", "ILLEGAL_ACTION", "Unexpected failure"])(
    "clears retry, resets pending, and shows an error when retried action fails with %s",
    async (serverError) => {
      rpcMock
        .mockResolvedValueOnce({ state: makeState(1), playerId: "p1" })
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockRejectedValueOnce(new Error(serverError))
        .mockResolvedValue({ state: makeState(2), playerId: "p1" });

      const hook = mountUseRoom("ABCDEF");

      await act(async () => {
        await Promise.resolve();
      });
      expect(hook.current().state?.sequence).toBe(1);

      await act(async () => {
        await hook.current().send("bet", { amount: 10 });
      });

      expect(hook.current().pending).toBe(true);
      expect(hook.current().connected).toBe(false);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });

      expect(hook.current().pending).toBe(false);
      expect(hook.current().connected).toBe(true);
      expect(hook.current().error.length).toBeGreaterThan(0);
      expect(toastMock.error).toHaveBeenCalledTimes(1);

      await act(async () => {
        await hook.current().send("pack");
      });

      expect(rpcMock).toHaveBeenLastCalledWith({
        data: expect.objectContaining({ type: "pack" }),
      });
      expect(hook.current().pending).toBe(false);
      expect(hook.current().state?.sequence).toBe(2);
      hook.unmount();
    },
  );

  it("computes clockOffset from snapshot serverNow", async () => {
    const serverNow = Date.now() + 120_000;
    rpcMock.mockResolvedValueOnce({ state: makeState(1), playerId: "p1", serverNow });

    const hook = mountUseRoom("ABCDEF");
    await act(async () => {
      await Promise.resolve();
    });

    expect(hook.current().clockOffset).toBe(120_000);
    hook.unmount();
  });

  it("refreshes immediately on online event and skips background interval when hidden", async () => {
    rpcMock.mockResolvedValue({ state: makeState(1), playerId: "p1", serverNow: Date.now() });

    const hook = mountUseRoom("ABCDEF");
    await act(async () => {
      await Promise.resolve();
    });
    expect(rpcMock).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(rpcMock).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await Promise.resolve();
    });
    expect(rpcMock).toHaveBeenCalledTimes(2);
    hook.unmount();
  });

  it("broadcasts toast notifications and vibrates for all players when turn or winner events arrive", async () => {
    const vibrateMock = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: vibrateMock, configurable: true });

    const s1 = makeState(1);
    s1.players = [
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
        lastSeen: 1000,
      },
      {
        id: "p2",
        name: "Guest",
        balance: 4990,
        ready: true,
        seen: false,
        status: "ACTIVE",
        contribution: 10,
        removed: false,
        joined: 1000,
        lastSeen: 1000,
      },
    ];
    s1.turn = "p1";

    const s2 = structuredClone(s1);
    s2.sequence = 2;
    s2.status = "COMPLETED";
    s2.pot = 0;
    s2.results.push({
      round: 1,
      winner: "p1",
      amount: 20,
      previous: 4990,
      balance: 5010,
      duration: 5000,
    });
    s2.events.push({
      id: "evt-win",
      at: 2000,
      actor: "p1",
      type: "confirm",
      amount: 0,
      round: 1,
      turn: 1,
    });

    rpcMock
      .mockResolvedValueOnce({ state: s1, playerId: "p2" })
      .mockResolvedValueOnce({ state: s2, playerId: "p2" });

    const hook = mountUseRoom("ABCDEF");
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

    expect(toastMock.success).toHaveBeenCalledWith(expect.stringContaining("Host won ₹20"), {
      id: "winner-alert",
    });
    expect(vibrateMock).toHaveBeenCalledWith([80, 40, 120]);
    hook.unmount();
  });
});

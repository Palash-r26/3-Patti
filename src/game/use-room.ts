import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { roomAction, roomHistory } from "./rooms.functions";
import { rupees, type Action, type Event, type State } from "./shared";
import { friendly } from "@/components/arena/shell";
import { toast } from "sonner";

function isNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const msg = error instanceof Error ? error.message.toLowerCase() : "";
  return (
    msg.includes("fetch") ||
    msg.includes("network") ||
    msg.includes("load failed") ||
    msg.includes("offline")
  );
}

function vibrateIfAllowed(pattern: number | number[]) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (localStorage.getItem("arena-vibration") === "false") return;
  navigator.vibrate(pattern);
}

function notifyTabIfHidden(title: string, body: string, tag: string) {
  if (
    typeof document === "undefined" ||
    document.visibilityState !== "hidden" ||
    typeof Notification === "undefined" ||
    Notification.permission !== "granted" ||
    localStorage.getItem("arena-tab-alerts") !== "true"
  ) {
    return;
  }
  try {
    const n = new Notification(title, { body, tag });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    /* ignore blocked browser notifications */
  }
}

function notifyStateChanges(
  state: State,
  playerId: string,
  prevEventId: string | null,
  prevTurn: string | null,
) {
  const playerName = (id: string) =>
    id === playerId ? "You" : (state.players.find((p) => p.id === id)?.name ?? "Player");

  if (prevEventId !== null && state.events.length > 0) {
    const idx = state.events.findIndex((e) => e.id === prevEventId);
    const fresh = idx >= 0 ? state.events.slice(idx + 1) : state.events.slice(-1);
    const notifyWinner = () => {
      const result = state.results.at(-1);
      const ids = result?.winners?.length ? result.winners : result ? [result.winner] : [];
      const winnerLabel = ids.length ? ids.map(playerName).join(" & ") : "Winner";
      const potAmount = result ? rupees(result.amount) : "";
      if (ids.length > 1) {
        toast.success(`🤝 Tie · ${winnerLabel} split ${potAmount}!`, { id: "winner-alert" });
        vibrateIfAllowed([80, 40, 120]);
        notifyTabIfHidden("Pot Split (Tie)", `${winnerLabel} split ${potAmount}!`, "arena-winner");
      } else {
        toast.success(`🏆 ${winnerLabel} won ${potAmount}!`, { id: "winner-alert" });
        vibrateIfAllowed([80, 40, 120]);
        notifyTabIfHidden("Winner Announced", `${winnerLabel} won ${potAmount}!`, "arena-winner");
      }
    };
    for (const ev of fresh) {
      if (ev.type === "confirm" || ev.type === "tie") {
        notifyWinner();
      } else if (ev.type === "correct") {
        const winner = state.results.at(-1);
        const winnerLabel = winner ? playerName(winner.winner) : "Winner";
        toast.success(`Winner updated to ${winnerLabel}`, { id: "winner-alert" });
        vibrateIfAllowed([60, 30, 80]);
      } else if (ev.type === "bet") {
        toast(`${playerName(ev.actor)} placed Chaal ${rupees(ev.amount)}`);
      } else if (ev.type === "seen") {
        toast(`${playerName(ev.actor)} is now SEEN`);
      } else if (ev.type === "pack") {
        toast(`${playerName(ev.actor)} packed`);
        if (state.status === "COMPLETED" && state.results.at(-1)?.round === state.round) {
          notifyWinner();
        }
      } else if (
        (ev.type === "timeout-pack" ||
          ev.type === "sideshow-result" ||
          ev.type === "leave" ||
          ev.type === "kick") &&
        state.status === "COMPLETED" &&
        state.results.at(-1)?.round === state.round
      ) {
        notifyWinner();
      } else if (ev.type === "show") {
        toast.success(`${playerName(ev.actor)} called SHOW!`, { id: "show-alert" });
        vibrateIfAllowed([60]);
      } else if (ev.type === "sideshow") {
        const targetPlayerId = state.sideshow?.target;
        const targetLabel = targetPlayerId ? playerName(targetPlayerId) : "another player";
        toast(`${playerName(ev.actor)} requested a sideshow with ${targetLabel}`, {
          id: "sideshow-alert",
        });
        if (state.sideshow?.target === playerId) {
          notifyTabIfHidden(
            "Sideshow Request",
            `${playerName(ev.actor)} requested to compare cards.`,
            "arena-sideshow",
          );
        }
      } else if (ev.type === "respond" && state.sideshowRechoose && state.turn === playerId) {
        toast(`${playerName(ev.actor)} declined — select another player for sideshow`, {
          id: "sideshow-alert",
        });
      } else if (ev.type === "respond" && state.sideshow?.status === "PENDING") {
        toast(
          `${playerName(ev.actor)} declined — auto-forwarded to ${playerName(state.sideshow.target)}`,
          {
            id: "sideshow-alert",
          },
        );
      } else if (ev.type === "start" || ev.type === "next") {
        toast.success(`Round ${state.round} opened · Place Boot ${rupees(state.settings.boot)}`, {
          id: "round-alert",
        });
        vibrateIfAllowed(40);
      } else if (ev.type === "boot") {
        if (state.status === "ACTIVE") {
          toast.success(`All boots in · Pot ${rupees(state.pot)}!`, { id: "round-alert" });
          vibrateIfAllowed(50);
        } else {
          toast(`${playerName(ev.actor)} placed Boot ${rupees(state.settings.boot)}`);
        }
      } else if (ev.type === "pause") {
        toast("Arena paused by host", { id: "pause-alert" });
      } else if (ev.type === "resume") {
        toast("Arena resumed", { id: "pause-alert" });
      } else if (ev.type === "lobby") {
        toast("Returning to room lobby…", { id: "lobby-alert" });
      }
    }
  }

  if (
    prevTurn !== null &&
    state.status === "ACTIVE" &&
    !state.paused &&
    state.turn === playerId &&
    prevTurn !== playerId
  ) {
    toast.success("Your chance! Take your action", { id: "turn-alert" });
    vibrateIfAllowed(50);
    notifyTabIfHidden("Your Chance · Teen Patti Arena", "It’s your turn to act.", "arena-turn");
  }
}

export function useRoom(code: string) {
  const rpc = useServerFn(roomAction);
  const [state, setState] = useState<State | null>(null);
  const [playerId, setPlayerId] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [connected, setConnected] = useState(true);
  const [clockOffset, setClockOffset] = useState(0);
  const token = useRef("");
  const sequence = useRef(-1);
  const clockOffsetRef = useRef<number | null>(null);
  const connectedRef = useRef(true);
  const errorRef = useRef("");
  const lastEventId = useRef<string | null>(null);
  const lastTurn = useRef<string | null>(null);
  const roomStatus = useRef<State["status"]>("ACTIVE");
  const busy = useRef(false);
  const refreshing = useRef(false);
  const retry = useRef<Action | null>(null);
  const accept = useCallback((result: { state: State; playerId: string; serverNow?: number }) => {
    if (typeof result.serverNow === "number" && Number.isFinite(result.serverNow)) {
      const nextOffset = result.serverNow - Date.now();
      if (clockOffsetRef.current === null || Math.abs(nextOffset - clockOffsetRef.current) > 1000) {
        clockOffsetRef.current = nextOffset;
        setClockOffset(nextOffset);
      }
    }
    roomStatus.current = result.state.status;
    if (result.state.sequence > sequence.current || sequence.current === -1) {
      if (sequence.current !== -1) {
        notifyStateChanges(result.state, result.playerId, lastEventId.current, lastTurn.current);
      }
      lastEventId.current = result.state.events.at(-1)?.id ?? "";
      lastTurn.current = result.state.turn;
      sequence.current = result.state.sequence;
      setState(result.state);
      setPlayerId(result.playerId);
    }
    if (!connectedRef.current) {
      connectedRef.current = true;
      setConnected(true);
    }
    if (errorRef.current) {
      errorRef.current = "";
      setError("");
    }
  }, []);
  useEffect(() => {
    retry.current = null;
    busy.current = false;
    refreshing.current = false;
    sequence.current = -1;
    lastEventId.current = null;
    lastTurn.current = null;
    roomStatus.current = "ACTIVE";
    setPending(false);
    token.current = localStorage.getItem(`arena-session-${code}`) ?? "";
    if (!token.current) {
      setError("Join this room to take your seat.");
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    async function refresh() {
      if (busy.current || refreshing.current || stopped) return;
      refreshing.current = true;
      const retrying = retry.current;
      try {
        const intent = retrying ?? {
          code,
          token: token.current,
          actionId: crypto.randomUUID(),
          type: "snapshot" as const,
        };
        const result = await rpc({ data: intent });
        if (!stopped) {
          accept(result);
          if (retrying) {
            retry.current = null;
            setPending(false);
          }
        }
      } catch (e) {
        if (!stopped) {
          const message = e instanceof Error ? e.message : "Unable to reconnect";
          if (retrying && !isNetworkFailure(e)) {
            retry.current = null;
            setPending(false);
            connectedRef.current = true;
            setConnected(true);
            const text = friendly(message) || "Action could not be completed.";
            errorRef.current = text;
            setError(text);
            toast.error(text);
          } else {
            connectedRef.current = false;
            setConnected(false);
            if (message.includes("INVALID_SESSION")) {
              const text = friendly("INVALID_SESSION");
              errorRef.current = text;
              setError(text);
            }
          }
        }
      } finally {
        refreshing.current = false;
      }
    }
    const scheduleNext = () => {
      if (stopped) return;
      const delay =
        roomStatus.current === "BOOTING" ||
        roomStatus.current === "ACTIVE" ||
        roomStatus.current === "REVIEW"
          ? 800
          : 1500;
      timer = setTimeout(() => {
        if (typeof document === "undefined" || document.visibilityState !== "hidden") {
          void refresh();
        }
        scheduleNext();
      }, delay);
    };
    void refresh();
    scheduleNext();
    const wake = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void refresh();
      }
    };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [code, rpc, accept]);
  const send = async (
    type: Action["type"],
    extra: Partial<Pick<Action, "amount" | "target" | "targets" | "settings" | "accept">> = {},
  ): Promise<boolean> => {
    if (busy.current || retry.current) return false;
    busy.current = true;
    setPending(true);
    setError("");
    const intent: Action = {
      code,
      token: token.current,
      actionId: crypto.randomUUID(),
      type,
      ...extra,
    };
    try {
      const result = await rpc({ data: intent });
      accept(result);
      vibrateIfAllowed(type === "confirm" || type === "tie" || type === "show" ? [70, 40, 90] : 35);
      if (localStorage.getItem("arena-sound") === "true") {
        try {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.value = type === "bet" ? 440 : 660;
          gain.gain.value = 0.025;
          osc.start();
          osc.stop(ctx.currentTime + 0.1);
          osc.onended = () => void ctx.close();
        } catch {
          /* ignore audio playback errors */
        }
      }
      return true;
    } catch (e) {
      const m = e instanceof Error ? e.message : "Unable to save your action";
      if (!navigator.onLine || isNetworkFailure(e)) {
        retry.current = intent;
        connectedRef.current = false;
        setConnected(false);
        toast("Action pending. Reconnecting…");
      } else {
        const text = friendly(m);
        errorRef.current = text;
        setError(text);
        toast.error(text);
      }
      return false;
    } finally {
      busy.current = false;
      if (!retry.current) setPending(false);
    }
  };
  return { state, playerId, error, pending, connected, clockOffset, send };
}

export function useRoomHistory(
  code: string,
  enabled: boolean,
  sequence: number | undefined,
): Event[] | null {
  const fetchHistory = useServerFn(roomHistory);
  const token =
    typeof window !== "undefined" ? (localStorage.getItem(`arena-session-${code}`) ?? "") : "";
  const { data } = useQuery({
    queryKey: ["room-history", code, sequence],
    queryFn: async () => (await fetchHistory({ data: { code, token } })).events,
    enabled: Boolean(enabled && sequence !== undefined && token),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  return data ?? null;
}

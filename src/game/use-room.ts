import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { roomAction } from "./rooms.functions";
import { type State, type Action } from "./shared";
import { friendly } from "@/components/arena/shell";
import { toast } from "sonner";
export function useRoom(code: string) {
  const rpc = useServerFn(roomAction);
  const [state, setState] = useState<State | null>(null);
  const [playerId, setPlayerId] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [connected, setConnected] = useState(true);
  const token = useRef("");
  const sequence = useRef(-1);
  const busy = useRef(false);
  const retry = useRef<Action | null>(null);
  const accept = useCallback((result: { state: State; playerId: string }) => {
    if (result.state.sequence >= sequence.current) {
      sequence.current = result.state.sequence;
      setState(result.state);
      setPlayerId(result.playerId);
    }
    setConnected(true);
    setError("");
  }, []);
  useEffect(() => {
    token.current = localStorage.getItem(`arena-session-${code}`) ?? "";
    if (!token.current) {
      setError("Join this room to take your seat.");
      return;
    }
    let stopped = false;
    async function refresh() {
      if (busy.current || stopped) return;
      try {
        const intent = retry.current ?? {
          code,
          token: token.current,
          actionId: crypto.randomUUID(),
          type: "snapshot" as const,
        };
        const result = await rpc({ data: intent });
        if (!stopped) {
          accept(result);
          if (retry.current) {
            retry.current = null;
            setPending(false);
            busy.current = false;
          }
        }
      } catch (e) {
        if (!stopped) {
          setConnected(false);
          const message = e instanceof Error ? e.message : "Unable to reconnect";
          if (message.includes("INVALID_SESSION")) setError(friendly("INVALID_SESSION"));
        }
      }
    }
    void refresh();
    const timer = setInterval(refresh, 1500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [code, rpc, accept]);
  const send = async (
    type: Action["type"],
    extra: Partial<Pick<Action, "amount" | "target" | "settings" | "accept">> = {},
  ) => {
    if (busy.current || retry.current) return;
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
      if (localStorage.getItem("arena-vibration") === "true") navigator.vibrate?.(35);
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
        } catch {}
      }
      toast.success(
        type === "bet" ? "Bet placed" : type === "seen" ? "You’re playing seen" : "Arena updated",
      );
    } catch (e) {
      const m = e instanceof Error ? e.message : "Unable to save your action";
      if (!navigator.onLine || m.toLowerCase().includes("fetch")) {
        retry.current = intent;
        setConnected(false);
        toast("Action pending. Reconnecting…");
      } else {
        setError(friendly(m));
        toast.error(friendly(m));
      }
    } finally {
      busy.current = false;
      if (!retry.current) setPending(false);
    }
  };
  return { state, playerId, error, pending, connected, send };
}

"use client";

import { useEffect, useState } from "react";

type State =
  | { kind: "idle" }
  | { kind: "unsupported" }
  | { kind: "saving"; done: number; total: number }
  | { kind: "saved"; failed: number };

/**
 * Saves a trip's pages and photos to the device, for the stretches without
 * signal. Only offered where a service worker is running.
 */
export default function SaveOffline({ urls }: { urls: string[] }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") {
      setState({ kind: "unsupported" });
    }
  }, []);

  async function save() {
    const reg = await navigator.serviceWorker.ready;
    if (!reg.active) return;
    const channel = new MessageChannel();
    setState({ kind: "saving", done: 0, total: urls.length });
    channel.port1.onmessage = (e) => {
      if (e.data?.type === "progress") {
        setState({ kind: "saving", done: e.data.done, total: e.data.total });
      } else if (e.data?.type === "done") {
        setState({ kind: "saved", failed: e.data.failed?.length ?? 0 });
      }
    };
    reg.active.postMessage({ type: "save-trip", urls }, [channel.port2]);
  }

  if (state.kind === "unsupported") return null;

  return (
    <button
      type="button"
      onClick={save}
      disabled={state.kind === "saving"}
      className="rounded-full border border-ink/12 bg-cream px-5 py-2.5 text-sm text-forest transition hover:border-clay disabled:opacity-60"
    >
      {state.kind === "idle" && "Save for offline"}
      {state.kind === "saving" && `Saving ${state.done}/${state.total}…`}
      {state.kind === "saved" &&
        (state.failed === 0
          ? "Saved — works without signal"
          : `Saved, ${state.failed} page${state.failed === 1 ? "" : "s"} missed — try again`)}
    </button>
  );
}

import { useEffect, useState } from "react";
import { BASE_URL } from "./replay/constants";
import { useMt5Symbol } from "./useMt5Symbol";

interface ReplayWasmModule {
  default: (options?: { module_or_path: string | URL | Response }) => Promise<unknown>;
  mount_replay_app: (rootId: string, apiBaseUrl: string, initialSymbol: string) => void;
  unmount_replay_app: () => void;
}

const ROOT_ID = "replay-wasm-root";

export default function ReplayWasmPage() {
  const { symbol } = useMt5Symbol();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    let modRef: ReplayWasmModule | null = null;

    async function boot() {
      try {
        setStatus("loading");
        setErrorMsg("");
        const wasmUrl = "/replay-wasm/replay_wasm.js";
        const mod = (await import(/* @vite-ignore */ wasmUrl)) as ReplayWasmModule;
        await mod.default({ module_or_path: "/replay-wasm/replay_wasm_bg.wasm" });
        if (cancelled) return;
        modRef = mod;
        mod.mount_replay_app(ROOT_ID, BASE_URL, symbol);
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    }

    boot();

    return () => {
      cancelled = true;
      try {
        modRef?.unmount_replay_app();
      } catch {
        // ignore unmount race
      }
    };
  }, [symbol]);

  return (
    <div className="w-full min-h-[calc(100vh-4rem)] bg-slate-950">
      {status === "loading" && (
        <div className="flex items-center justify-center py-12 text-xs font-mono text-slate-400">
          Loading Rust/WASM Replay engine...
        </div>
      )}
      {status === "error" && (
        <div className="m-4 rounded-xl border border-rose-500/40 bg-rose-950/60 p-4 text-xs text-rose-200 font-mono">
          Failed to initialize Rust/WASM Replay: {errorMsg}
        </div>
      )}
      <div id={ROOT_ID} className="w-full" />
    </div>
  );
}

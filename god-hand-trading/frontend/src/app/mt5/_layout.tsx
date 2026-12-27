import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation } from "react-router";
import { motion } from "framer-motion";
import MT5Sidebar from "./components/MT5Sidebar";
import InstrumentSelector from "./components/InstrumentSelector";
import Dashboard from "./dashboard";

const Trades = lazy(() => import("./trades"));
const Rongsokan = lazy(() => import("./rongsokan"));
const Performance = lazy(() => import("./performance"));
const Agents = lazy(() => import("./agents"));
const Settings = lazy(() => import("./settings"));
const Database = lazy(() => import("./database"));
const ReplayTrades = lazy(() => import("./replay"));
const ReplayOriginal = lazy(() => import("./replay-original"));
const SimulationOfDead = lazy(() => import("./simulation"));
const CaseFinder = lazy(() => import("./case-finder"));
const StrategyGuide = lazy(() => import("./strategy-guide"));
const StrategyGuidePivot = lazy(() => import("./strategy-guide-pivot"));
const StrategyGuideChoch = lazy(() => import("./strategy-guide-choch"));
const StrategyGuideBos = lazy(() => import("./strategy-guide-bos"));
const StrategyGuideFilter = lazy(() => import("./strategy-guide-filter"));
const StrategyGuideTrigger = lazy(() => import("./strategy-guide-trigger"));
const StrategyGuideRisk = lazy(() => import("./strategy-guide-risk"));

const pages = [
  { path: "/mt5", Component: Dashboard },
  { path: "/mt5/trades", Component: Trades },
  { path: "/mt5/rongsokan", Component: Rongsokan },
  { path: "/mt5/performance", Component: Performance },
  { path: "/mt5/agents", Component: Agents },
  { path: "/mt5/settings", Component: Settings },
  { path: "/mt5/database", Component: Database },
  { path: "/mt5/replay", Component: ReplayTrades },
  { path: "/mt5/replay-original", Component: ReplayOriginal },
  { path: "/mt5/simulation", Component: SimulationOfDead },
  { path: "/mt5/case-finder", Component: CaseFinder },
  { path: "/mt5/strategy-guide", Component: StrategyGuide },
  { path: "/mt5/strategy-guide/pivot", Component: StrategyGuidePivot },
  { path: "/mt5/strategy-guide/choch", Component: StrategyGuideChoch },
  { path: "/mt5/strategy-guide/bos", Component: StrategyGuideBos },
  { path: "/mt5/strategy-guide/filter", Component: StrategyGuideFilter },
  { path: "/mt5/strategy-guide/trigger", Component: StrategyGuideTrigger },
  { path: "/mt5/strategy-guide/risk", Component: StrategyGuideRisk },
];

// Ultra-Smooth Micro-Fade Transition (Performance Optimized)
const pageTransition = {
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1] as const,
};

const pageFallback = (
  <div
    className="flex size-full items-center justify-center"
    style={{ background: "var(--bg-page)" }}
  >
    <div className="h-5 w-5 animate-spin rounded-full border-2 border-sky-500 border-t-transparent" />
  </div>
);

export default function MT5Layout() {
  const location = useLocation();
  const [mounted, setMounted] = useState(() => new Set([location.pathname]));
  const hasInlineInstrument =
    location.pathname === "/mt5" ||
    location.pathname === "/mt5/trades" ||
    location.pathname === "/mt5/rongsokan" ||
    location.pathname === "/mt5/performance" ||
    location.pathname === "/mt5/replay" ||
    location.pathname === "/mt5/replay-original" ||
    location.pathname === "/mt5/simulation" ||
    location.pathname === "/mt5/case-finder";

  useEffect(() => {
    setMounted(prev => {
      if (prev.has(location.pathname)) return prev;
      return new Set(prev).add(location.pathname);
    });
  }, [location.pathname]);

  return (
    <div className="flex size-full overflow-hidden">
      <MT5Sidebar />
      <div className="relative flex-1 flex flex-col min-w-0">
        {!hasInlineInstrument && (
          <div className="flex items-center justify-end gap-2 px-4 py-2 border-b border-sky-200/60 bg-white/75 backdrop-blur-md z-30 flex-shrink-0">
            <InstrumentSelector />
          </div>
        )}
        <div className="relative flex-1 min-h-0">
          {pages.map(({ path, Component }) => {
            const isActive = location.pathname === path;
            return mounted.has(path) || isActive ? (
              <div
                key={path}
                className="size-full overflow-auto"
                style={{ display: isActive ? "" : "none" }}
              >
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{
                    opacity: isActive ? 1 : 0,
                    y: isActive ? 0 : 4,
                  }}
                  transition={pageTransition}
                  className="size-full"
                >
                  <Suspense fallback={pageFallback}>
                    <Component />
                  </Suspense>
                </motion.div>
              </div>
            ) : null;
          })}
        </div>
      </div>
    </div>
  );
}

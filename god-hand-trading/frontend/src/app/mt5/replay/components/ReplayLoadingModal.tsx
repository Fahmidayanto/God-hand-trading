// Loading Replay Data progress modal for the MT5 Replay module (moved verbatim from replay.tsx).
import { memo } from "react";

export interface ReplayLoadingModalProps {
  loadProgress: {
    visible: boolean;
    percent: number;
    step: string;
  };
}

function ReplayLoadingModalInner({ loadProgress }: ReplayLoadingModalProps) {
  return (
    <>
      {/* Progress popup for Loading Replay Data - Sovereign Platinum Glassmorphism */}
      {loadProgress.visible && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-md animate-in fade-in duration-200">
          <style>{`
            @keyframes spinRing1 {
              0% { transform: rotateZ(0deg); }
              100% { transform: rotateZ(360deg); }
            }
            @keyframes spinRing2 {
              0% { transform: rotateZ(0deg) rotateX(30deg); }
              100% { transform: rotateZ(360deg) rotateX(30deg); }
            }
            @keyframes spinRing3 {
              0% { transform: rotateZ(0deg); }
              100% { transform: rotateZ(360deg); }
            }
            @keyframes pulseCoreDot {
              0% { transform: scale(0.8); opacity: 0.7; }
              100% { transform: scale(1.25); opacity: 1; filter: drop-shadow(0 0 10px rgba(2,132,199,0.8)); }
            }
          `}</style>
          
          <div className="relative w-full max-w-sm rounded-3xl border border-blue-200/90 bg-white/95 p-7 shadow-[0_25px_60px_-15px_rgba(37,99,235,0.22),0_10px_30px_rgba(0,0,0,0.06)] backdrop-blur-2xl text-center flex flex-col items-center animate-in zoom-in-95 duration-200 overflow-hidden">
            {/* Top Accent Line */}
            <div className="absolute top-0 left-0 w-full h-[3px] bg-gradient-to-r from-sky-400 via-blue-600 to-indigo-600 shadow-[0_0_12px_rgba(37,99,235,0.5)]" />

            {/* Kinetic 3D Multi-Ring Gyro Stage */}
            <div className="relative w-32 h-32 mb-5 flex items-center justify-center rounded-2xl bg-gradient-to-br from-sky-50/90 via-blue-50/50 to-indigo-50/60 border border-blue-100/80 shadow-inner" style={{ perspective: "800px" }}>
              <div
                className="relative w-24 h-24"
                style={{
                  transformStyle: "preserve-3d",
                  transform: "rotateX(55deg) rotateY(15deg)",
                }}
              >
                {/* Ring 1 - Sapphire Sky */}
                <div
                  className="absolute inset-0 rounded-full border-2 border-transparent border-t-sky-500 border-r-sky-500 shadow-[0_0_12px_rgba(2,132,199,0.5)]"
                  style={{ animation: "spinRing1 1.8s cubic-bezier(0.4, 0, 0.2, 1) infinite" }}
                />
                {/* Ring 2 - Deep Indigo */}
                <div
                  className="absolute inset-2.5 rounded-full border-2 border-transparent border-b-indigo-600 border-l-indigo-600 shadow-[0_0_12px_rgba(79,70,229,0.5)]"
                  style={{ animation: "spinRing2 1.4s cubic-bezier(0.4, 0, 0.2, 1) infinite reverse" }}
                />
                {/* Ring 3 - Vibrant Cyan */}
                <div
                  className="absolute inset-5 rounded-full border-2 border-transparent border-t-cyan-500 border-l-cyan-500 shadow-[0_0_10px_rgba(6,182,212,0.5)]"
                  style={{ animation: "spinRing3 2.2s linear infinite" }}
                />
                {/* Center Glowing Core */}
                <div
                  className="absolute top-1/2 left-1/2 w-3.5 h-3.5 -mt-[7px] -ml-[7px] rounded-full bg-gradient-to-tr from-sky-600 to-indigo-600 shadow-[0_0_12px_rgba(2,132,199,0.9),0_0_20px_rgba(56,189,248,0.8)]"
                  style={{ animation: "pulseCoreDot 1s ease-in-out infinite alternate" }}
                />
              </div>
            </div>

            {/* Title & Status */}
            <div className="text-xs font-extrabold uppercase tracking-widest text-sky-700 mb-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-600 animate-ping inline-block" />
              <span>Memuat Dataset Replay</span>
            </div>

            {/* Percentage Display */}
            <div className="text-4xl font-black font-mono tracking-tight text-slate-900 mb-1.5">
              {loadProgress.percent}%
            </div>

            {/* Step Label */}
            <div className="text-xs text-slate-600 font-semibold max-w-[280px] truncate mb-4">
              {loadProgress.step || "Memproses dataset..."}
            </div>

            {/* Progress Bar Container */}
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-blue-200/80 p-0.5 shadow-inner">
              <div
                className="h-full bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 rounded-full transition-all duration-150 shadow-[0_0_10px_rgba(37,99,235,0.4)]"
                style={{ width: `${loadProgress.percent}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export const ReplayLoadingModal = memo(ReplayLoadingModalInner);

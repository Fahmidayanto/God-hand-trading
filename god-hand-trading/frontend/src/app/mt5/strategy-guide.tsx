import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  BookOpen,
  Sparkles,
  GitBranch,
  Filter,
  ShieldCheck,
  SlidersHorizontal,
  Layers,
  ArrowRight,
  Database,
  Gauge,
  Clock,
  FileSpreadsheet,
  Binary,
  TrendingUp,
  TrendingDown,
  Cpu,
  Search,
  ChevronRight,
  Info,
  Workflow,
  Repeat,
  CircleDot,
  Maximize2,
  X,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import MT5Footer from "./components/MT5Footer";
import { CARD_PNG_MAP } from "./components/StructureDiagrams";
import {
  ACCENT_RGB,
  ACCENT_VAR,
  CSV_OUTPUTS,
  DST_RULE,
  EA_META,
  ENTRY_FILTERS,
  ENTRY_RULES,
  LIFECYCLE,
  PARAMETER_CATEGORIES,
  PARAMETERS,
  PIPELINE,
  RISK_RULES,
  SESSION_WINDOWS,
  SPREAD_TRACKING,
  STATE_RESUME,
  STRUCTURE_RULES,
  TABS,
  type AccentKey,
  type FilterSpec,
  type RuleCard,
  type TabKey,
} from "./data/vibraniumBlueprint";

const TAB_ICONS: Record<TabKey, typeof BookOpen> = {
  overview: BookOpen,
  structure: GitBranch,
  execution: Filter,
  risk: ShieldCheck,
  other: SlidersHorizontal,
};

const STRUCTURE_ICONS = [Layers, Repeat, TrendingUp, Binary, Clock];
const LIFE_ICONS = [Sparkles, Workflow, Database];
const ENTRY_ICONS = [CircleDot, Info, Gauge];
const RISK_ICONS = [Gauge, ShieldCheck, TrendingUp, Clock];

function accentStyle(accent: AccentKey): React.CSSProperties {
  return {
    "--accent": ACCENT_VAR[accent],
    "--accent-rgb": ACCENT_RGB[accent],
  } as React.CSSProperties;
}

function SectionHeading({
  icon: Icon,
  title,
  subtitle,
  accent = "cyan",
  badge,
}: {
  icon: typeof BookOpen;
  title: string;
  subtitle: string;
  accent?: AccentKey;
  badge?: string;
}) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <div
        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border"
        style={{
          background: `rgba(${ACCENT_RGB[accent]}, 0.12)`,
          borderColor: `rgba(${ACCENT_RGB[accent]}, 0.35)`,
          color: ACCENT_VAR[accent],
          boxShadow: `0 0 18px rgba(${ACCENT_RGB[accent]}, 0.15)`,
        }}
      >
        <Icon size={18} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-bold text-[var(--text-primary)] text-lg leading-tight">{title}</h2>
          {badge ? (
            <span
              className="rounded-md border px-2 py-0.5 font-bold font-mono text-[10px]"
              style={{
                background: `rgba(${ACCENT_RGB[accent]}, 0.08)`,
                borderColor: `rgba(${ACCENT_RGB[accent]}, 0.3)`,
                color: ACCENT_VAR[accent],
              }}
            >
              {badge}
            </span>
          ) : null}
        </div>
        <p className="font-medium text-[12px] text-[var(--text-tertiary)]">{subtitle}</p>
      </div>
    </div>
  );
}

type ZoomPayload = { title: string; src: string };

function RuleCardView({
  card,
  icon: Icon,
  onZoom,
  onOpenDetail,
  detailLabel,
  compact = false,
}: {
  card: RuleCard;
  icon: typeof BookOpen;
  onZoom?: (payload: ZoomPayload) => void;
  onOpenDetail?: () => void;
  detailLabel?: string;
  compact?: boolean;
}) {
  const pngMeta = CARD_PNG_MAP[card.id];

  return (
    <div
      className={cn(
        "glass-card relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5",
        compact ? "p-3.5" : "p-5",
      )}
      style={accentStyle(card.accent)}
    >
      <div
        className="absolute top-0 right-0 left-0 h-[4px]"
        style={{
          background: `linear-gradient(90deg, var(--accent), rgba(var(--accent-rgb), 0.25))`,
        }}
      />
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border"
            style={{
              background: `rgba(var(--accent-rgb), 0.12)`,
              borderColor: `rgba(var(--accent-rgb), 0.32)`,
              color: "var(--accent)",
            }}
          >
            <Icon size={15} aria-hidden="true" />
          </div>
          <h3
            className={cn(
              "font-bold text-[var(--text-primary)]",
              compact ? "line-clamp-2 text-xs leading-tight sm:text-[13px]" : "truncate text-sm",
            )}
          >
            {card.title}
          </h3>
        </div>
        {compact && onOpenDetail ? (
          <button
            type="button"
            onClick={onOpenDetail}
            aria-label={detailLabel ?? "Detail"}
            title={detailLabel ?? "Detail"}
            className="flex h-7 w-7 flex-shrink-0 cursor-pointer items-center justify-center rounded-md border border-[rgba(var(--neon-blue-rgb),0.3)] bg-[rgba(var(--neon-blue-rgb),0.08)] text-[var(--neon-blue)] transition-colors hover:bg-[rgba(var(--neon-blue-rgb),0.16)]"
          >
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {pngMeta ? (
        <button
          type="button"
          onClick={() => onZoom?.({ title: card.title, src: pngMeta.src })}
          className={cn(
            "group relative block w-full cursor-pointer overflow-hidden rounded-xl border border-[rgba(var(--neon-blue-rgb),0.22)] bg-[#F4F8FF] p-1 text-left transition-all hover:border-[var(--neon-blue)] hover:shadow-md",
            compact ? "mb-3" : "mb-3.5",
          )}
          title="Klik untuk perbesar gambar"
        >
          <div className="aspect-[16/9] w-full overflow-hidden rounded-lg">
            <img
              src={pngMeta.src}
              alt={pngMeta.caption}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </div>
          <span className="absolute right-2.5 bottom-2.5 flex items-center gap-1 rounded-md border border-slate-200/80 bg-white/90 px-2 py-0.5 font-medium text-[10px] text-slate-700 opacity-85 shadow-sm backdrop-blur-sm transition-opacity group-hover:opacity-100">
            <Maximize2 size={10} aria-hidden="true" />
            Perbesar
          </span>
        </button>
      ) : null}

      <p
        className={cn(
          "mb-3 text-[12px] text-[var(--text-secondary)] leading-relaxed",
          compact && "line-clamp-2",
        )}
      >
        {card.summary}
      </p>
      {compact ? null : (
        <ul className="space-y-1.5">
          {card.points.map((point) => (
            <li key={point} className="flex items-start gap-2 text-[11.5px] text-[var(--text-secondary)] leading-snug">
              <ChevronRight
                size={12}
                className="mt-0.5 flex-shrink-0"
                style={{ color: "var(--accent)" }}
                aria-hidden="true"
              />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      )}
      {compact ? null : (
        <div className="mt-3 flex items-center justify-between gap-2 border-slate-200/70 border-t pt-2.5">
          <span className="font-mono text-[10px] text-[var(--text-muted)]">{card.lineRef}</span>
          {onOpenDetail ? (
            <button
              type="button"
              onClick={onOpenDetail}
              className="flex cursor-pointer items-center justify-center gap-1 rounded-md border border-[rgba(var(--neon-blue-rgb),0.3)] bg-[rgba(var(--neon-blue-rgb),0.08)] px-2.5 py-1 font-bold text-[10.5px] text-[var(--neon-blue)] transition-colors hover:bg-[rgba(var(--neon-blue-rgb),0.16)]"
            >
              {detailLabel ?? "Detail"}
              <ArrowRight size={11} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

function PipelineView() {
  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
      {PIPELINE.map((step) => (
        <div
          key={step.step}
          className="glass-card relative overflow-hidden p-4 transition-all duration-200 hover:-translate-y-0.5"
          style={accentStyle(step.accent)}
        >
          <div
            className="absolute top-0 right-0 left-0 h-[3px]"
            style={{
              background: `linear-gradient(90deg, var(--accent), transparent)`,
            }}
          />
          <div className="mb-2 flex items-center gap-2">
            <span
              className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg border font-black font-mono text-xs"
              style={{
                background: `rgba(var(--accent-rgb), 0.12)`,
                borderColor: `rgba(var(--accent-rgb), 0.32)`,
                color: "var(--accent)",
              }}
            >
              {step.step}
            </span>
            <div className="min-w-0">
              <h3 className="truncate font-bold text-[13px] text-[var(--text-primary)] leading-tight">{step.title}</h3>
              <p className="truncate font-medium text-[10px] text-[var(--text-tertiary)]">{step.subtitle}</p>
            </div>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{step.detail}</p>
          <div className="mt-2.5">
            <span className="font-mono text-[9.5px] text-[var(--text-muted)]">{step.lineRef}</span>
          </div>
        </div>
      ))}
      {/* Terminal node */}
      <div className="glass-chip flex flex-col items-center justify-center rounded-xl border border-dashed p-4 text-center">
        <ArrowRight size={20} className="mb-1.5 text-[var(--neon-cyan)]" aria-hidden="true" />
        <span className="font-bold text-[11px] text-[var(--text-secondary)]">Siklus Selesai</span>
        <span className="text-[10px] text-[var(--text-tertiary)]">Bar berikutnya mengulang pipeline</span>
      </div>
    </div>
  );
}

function MetaStat({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  icon: typeof BookOpen;
  accent: AccentKey;
}) {
  return (
    <div
      className="flex items-center gap-2.5 rounded-xl border p-3"
      style={{
        background: `rgba(${ACCENT_RGB[accent]}, 0.06)`,
        borderColor: `rgba(${ACCENT_RGB[accent]}, 0.22)`,
      }}
    >
      <div
        className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg"
        style={{
          background: `rgba(${ACCENT_RGB[accent]}, 0.12)`,
          color: ACCENT_VAR[accent],
        }}
      >
        <Icon size={13} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <div className="font-bold text-[9.5px] text-[var(--text-muted)] uppercase tracking-wider">{label}</div>
        <div className="truncate font-bold font-mono text-[12px] text-[var(--text-primary)]">{value}</div>
      </div>
    </div>
  );
}

function OverviewTab() {
  return (
    <div className="space-y-6">
      <div className="glass-card relative overflow-hidden p-5">
        <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-cyan)] via-[var(--neon-blue)] to-[var(--neon-purple)]" />
        <div className="mb-3 flex items-center gap-2">
          <Sparkles size={15} className="text-[var(--neon-cyan)]" aria-hidden="true" />
          <h2 className="font-bold text-[var(--text-primary)] text-sm">Tentang EA {EA_META.name}</h2>
        </div>
        <p className="mb-4 text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
          EA ini adalah sistem trading emas XAUUSD berbasis Smart Money Concepts (SMC). EA mendeteksi market structure
          pada M15 (HH/LL, CHoCH, BoS), memfilter sinyal dengan konfirmasi tren multi-timeframe (H1 &amp; H4), lalu
          mengelola posisi dengan Dynamic Scaling dan Trailing Stop. Seluruh trade &mdash; baik yang dieksekusi maupun
          ditolak &mdash; dicatat ke CSV untuk audit dan replay.
        </p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          <MetaStat label="Instrumen" value={EA_META.instrument} icon={Binary} accent="blue" />
          <MetaStat label="Timeframe" value={EA_META.timeframes} icon={Clock} accent="cyan" />
          <MetaStat label="Total Baris" value={`${EA_META.totalLines}`} icon={FileSpreadsheet} accent="purple" />
          <MetaStat label="Default Lot" value={EA_META.defaultLot} icon={Gauge} accent="emerald" />
          <MetaStat label="Harga Acuan" value={EA_META.basePrice} icon={TrendingUp} accent="amber" />
          <MetaStat label="Magic Number" value={EA_META.magicNumber} icon={Cpu} accent="ruby" />
        </div>
      </div>

      <div>
        <SectionHeading
          icon={Workflow}
          title="Pipeline Eksekusi"
          subtitle="Alur lengkap dari bar M15 baru hingga close dan export"
          accent="blue"
          badge="7 TAHAP"
        />
        <PipelineView />
      </div>

      <div>
        <SectionHeading
          icon={Layers}
          title="Lifecycle EA"
          subtitle="Urutan OnInit → OnTick → OnDeinit → OnTester"
          accent="purple"
          badge="4 FASE"
        />
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {LIFECYCLE.map((card, idx) => (
            <RuleCardView key={card.id} card={card} icon={LIFE_ICONS[idx] ?? Layers} />
          ))}
        </div>
      </div>
    </div>
  );
}

function StructureTab({ onZoom }: { onZoom: (payload: ZoomPayload) => void }) {
  const navigate = useNavigate();
  return (
    <div className="space-y-6">
      <SectionHeading
        icon={GitBranch}
        title="Penentuan Market Structure"
        subtitle="Swing pivot, CHoCH, BoS, EMA200 multi-timeframe, dan WarmUp"
        accent="blue"
        badge="M15"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {STRUCTURE_RULES.map((card, idx) => (
          <RuleCardView
            key={card.id}
            card={card}
            icon={STRUCTURE_ICONS[idx] ?? Layers}
            onZoom={onZoom}
            compact
            onOpenDetail={
              card.id === "struct-pivot"
                ? () => navigate("/mt5/strategy-guide/pivot")
                : card.id === "struct-choch"
                  ? () => navigate("/mt5/strategy-guide/choch")
                  : card.id === "struct-bos"
                    ? () => navigate("/mt5/strategy-guide/bos")
                    : undefined
            }
            detailLabel={
              card.id === "struct-choch"
                ? "Buka Simulasi CHoCH"
                : card.id === "struct-bos"
                  ? "Buka Simulasi BoS"
                  : "Buka Simulasi 25 Bar"
            }
          />
        ))}
      </div>

      <div className="glass-card relative overflow-hidden p-5">
        <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-purple)] to-[var(--neon-cyan)]" />
        <SectionHeading
          icon={Repeat}
          title="Alur Siklus Struktur"
          subtitle="Urutan state dari pivot awal hingga siklus BoS selesai"
          accent="purple"
        />
        <div className="flex flex-wrap items-center gap-2">
          {[
            "HH / LL Accepted",
            "CHoCH Bullish / Bearish",
            "post-CHoCH HH / LL",
            "BoS #1",
            "BoS #2 (MaxBoSCycle)",
            "Siklus Reset",
          ].map((label, idx, arr) => (
            <div key={label} className="flex items-center gap-2">
              <span className="rounded-lg border border-[rgba(var(--neon-blue-rgb),0.25)] bg-[rgba(var(--neon-blue-rgb),0.06)] px-3 py-1.5 font-mono font-semibold text-[11px] text-[var(--text-secondary)]">
                {label}
              </span>
              {idx < arr.length - 1 ? (
                <ChevronRight size={14} className="flex-shrink-0 text-[var(--neon-cyan)]" aria-hidden="true" />
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FilterCard({ spec }: { spec: FilterSpec }) {
  const on = spec.enabled;
  const accent: AccentKey = on ? "emerald" : "ruby";
  return (
    <div
      className="flex h-full flex-col justify-between overflow-hidden rounded-xl border border-slate-200/70 bg-white/70 p-3 transition-colors hover:bg-white"
      style={{
        borderTop: `3px solid ${ACCENT_VAR[accent]}`,
      }}
    >
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-black font-mono text-[var(--text-muted)] text-[11px]">
            {String(spec.order).padStart(2, "0")}
          </span>
          <span
            className="rounded-md border px-2 py-0.5 font-bold font-mono text-[10px]"
            style={{
              background: `rgba(${ACCENT_RGB[accent]}, 0.1)`,
              borderColor: `rgba(${ACCENT_RGB[accent]}, 0.32)`,
              color: ACCENT_VAR[accent],
            }}
          >
            {on ? "ON" : "OFF"}
          </span>
        </div>
        <div className="font-bold text-[var(--text-primary)] text-xs leading-tight sm:text-[13px]">
          {spec.name}
        </div>
        {spec.param !== "—" ? (
          <div className="mt-1.5 break-all rounded border border-slate-200/80 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            {spec.param} = {spec.defaultValue.toLowerCase()}
          </div>
        ) : null}
        <p className="mt-2 text-[11px] text-[var(--text-secondary)] leading-snug">{spec.rule}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-slate-200/70 border-t pt-2">
        <span className="font-mono text-[9.5px] text-[var(--text-muted)]">{spec.lineRef}</span>
        <span className="font-mono text-[9px] text-[var(--text-tertiary)]">reject: {spec.rejectReason}</span>
      </div>
    </div>
  );
}

function ExecutionTab({ onZoom }: { onZoom: (payload: ZoomPayload) => void }) {
  const navigate = useNavigate();
  return (
    <div className="space-y-6">
      <div className="glass-card relative overflow-hidden p-5">
        <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-amber)] to-[var(--neon-emerald)]" />
        <SectionHeading
          icon={Filter}
          title="5 Gate Filter Entry"
          subtitle="Dievaluasi berurutan; gate pertama yang gagal menjadi reject_reason"
          accent="amber"
          badge="BERURUTAN"
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {ENTRY_FILTERS.map((spec) => (
            <FilterCard key={spec.order} spec={spec} />
          ))}
        </div>
        <p className="mt-3 text-[11px] text-[var(--text-tertiary)] leading-snug">
          Gate 1 (H1) dan Gate 3 (EMA Slope) selalu aktif mengikuti logika bawaan. Gate 2 (H4) default ON. Gate 4 (Body
          Ratio) dan Gate 5 (Session) default OFF sehingga tidak memblokir entry kecuali diaktifkan.
        </p>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => navigate("/mt5/strategy-guide/filter")}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-bold text-amber-700 text-xs transition-colors hover:bg-amber-100"
          >
            <ExternalLink size={12} aria-hidden="true" />
            Lihat Simulasi Real (Filter Entry ON)
          </button>
        </div>
      </div>

      <SectionHeading
        icon={CircleDot}
        title="Aturan Eksekusi"
        subtitle="Trigger entry dan pencatatan reject (SL/TP dipisah ke tab Risk & Exit)"
        accent="emerald"
        badge="SMC"
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {ENTRY_RULES.map((card, idx) => (
          <RuleCardView
            key={card.id}
            card={card}
            icon={ENTRY_ICONS[idx] ?? Gauge}
            onZoom={onZoom}
            onOpenDetail={
              card.id === "entry-trigger" ? () => navigate("/mt5/strategy-guide/trigger") : undefined
            }
            compact
          />
        ))}
      </div>

      <div className="glass-card relative overflow-hidden p-5">
        <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-ruby)] to-[var(--neon-amber)]" />
        <SectionHeading
          icon={Info}
          title="Mode 1 / Mode 2 / Mode 3"
          subtitle="Validasi accepted level pada deteksi pivot"
          accent="ruby"
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {[
            {
              name: "Mode 1 — Pre-Accept",
              text: "Setelah CHoCH pertama, level referensi dikunci (hlAfterHHChochSaved) agar Mode 1 hanya aktif sekali per siklus.",
            },
            {
              name: "Mode 2 — Post Search",
              text: "Setelah BoS, HH/LL absolut di window dijadikan acuan. Level yang lebih rendah/tinggi dari acuan ditolak.",
            },
            {
              name: "Mode 3 — Continuation",
              text: "Validasi lanjutan memakai HH/LL terakhir dan Higher Low / Lower High untuk memastikan tren masih searah.",
            },
          ].map((m) => (
            <div
              key={m.name}
              className="rounded-xl border border-[rgba(220,38,38,0.2)] bg-[rgba(var(--neon-ruby-rgb,220,38,38),0.05)] p-3"
            >
              <div className="mb-1 font-bold font-mono text-[11px] text-[var(--neon-ruby)]">{m.name}</div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{m.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ExampleRow({ price, ratio, lot, sl }: { price: string; ratio: string; lot: string; sl: string }) {
  return (
    <div className="grid grid-cols-4 gap-2 rounded-lg border border-slate-200/70 bg-white/60 px-3 py-2 font-mono text-[11px]">
      <div className="font-bold text-[var(--text-primary)]">{price}</div>
      <div className="text-[var(--text-secondary)]">{ratio}</div>
      <div className="font-bold text-[var(--neon-emerald)]">{lot}</div>
      <div className="text-[var(--text-secondary)]">{sl}</div>
    </div>
  );
}

function RiskTab({ onZoom }: { onZoom: (payload: ZoomPayload) => void }) {
  const navigate = useNavigate();
  return (
    <div className="space-y-6">
      <SectionHeading
        icon={ShieldCheck}
        title="Manajemen Risiko, Trailing & Exit"
        subtitle="Dynamic scaling, SL/TP, trailing 3 tahap, dan aturan penutupan"
        accent="emerald"
        badge="RISK"
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {RISK_RULES.map((card, idx) => (
          <RuleCardView
            key={card.id}
            card={card}
            icon={RISK_ICONS[idx] ?? ShieldCheck}
            onZoom={onZoom}
            onOpenDetail={
              card.id === "risk-scaling" ||
              card.id === "risk-sltp" ||
              card.id === "risk-trailing" ||
              card.id === "risk-exit"
                ? () => navigate("/mt5/strategy-guide/risk")
                : undefined
            }
            compact
          />
        ))}
      </div>

      <div className="glass-card relative overflow-hidden p-5">
        <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-emerald)] to-[var(--neon-cyan)]" />
        <SectionHeading
          icon={Gauge}
          title="Contoh Perhitungan Dynamic Scaling (Data Real 2026)"
          subtitle="BaseReferencePrice = 4500, LotSize = 0.05, Default MaxSL/TP = 6000 poin"
          accent="emerald"
        />
        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <div className="min-w-[600px]">
            <div className="grid grid-cols-5 gap-2 border-slate-200/80 border-b bg-[rgba(var(--neon-blue-rgb),0.06)] px-3 py-2 font-bold text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
              <div>Struktur (Real)</div>
              <div>Harga Entry</div>
              <div>Ratio</div>
              <div>Lot Aktual</div>
              <div>SL / TP Awal (pts)</div>
            </div>
            <div className="divide-y divide-slate-200/70">
              {[
                { label: "BoS_1 SELL (29 Okt)", price: "4013.88", ratio: "0.8920x", lot: "0.06", sltp: "5352 / 5352" },
                { label: "CHoCH SELL (9 Jun)", price: "4284.99", ratio: "0.9522x", lot: "0.05", sltp: "5713 / 5713" },
                { label: "BoS_1 BUY (6 Jan · Z2)", price: "4459.54", ratio: "0.9910x", lot: "0.05", sltp: "5140 / 5946" },
                { label: "BoS_1 BUY (20 Jan)", price: "4695.28", ratio: "1.0434x", lot: "0.05", sltp: "6260 / 6260" },
                { label: "CHoCH BUY (27 Feb)", price: "5212.99", ratio: "1.1584x", lot: "0.04", sltp: "6746 / 6951" },
              ].map((row) => (
                <div key={row.label} className="grid grid-cols-5 gap-2 px-3 py-2 font-mono text-[11px] text-[var(--text-secondary)]">
                  <div className="font-semibold text-[var(--text-primary)]">{row.label}</div>
                  <div>{row.price}</div>
                  <div className="text-blue-700">{row.ratio}</div>
                  <div className="font-bold text-emerald-700">{row.lot}</div>
                  <div>{row.sltp}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-2.5 text-[11px] text-[var(--text-tertiary)] leading-snug">
          Ratio = entryPrice / 4500. Lot = max(0.01, 0.05 / ratio) — terlihat nyata saat emas naik dari 4013 ke 5212,
          lot turun dari 0.06 ke 0.04 dan jarak TP naik dari 5352 ke 6951 poin agar risiko USD tetap stabil.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <div className="mb-1 font-bold text-[11.5px] text-slate-800">
              Contoh Mudah: Tanpa Base Reference (Entry 1000, LL 970)
            </div>
            <p>
              Jarak ke LL = <strong>3000 pts</strong>. Karena angka kaku, bot tetap mengurangi buffer 2000 pts:{" "}
              <strong>970 - 20 = 950.00 (5000 pts)</strong> — jadi kelebaran. Lot tetap <strong>0.05</strong>, risiko
              maksimal ikut membesar (250 USD di SL 5000 pts).
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/55 p-3 text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <div className="mb-1 font-bold text-[11.5px] text-emerald-800">
              Contoh Mudah: Pakai Base Reference 4500 (Aktif di Bot)
            </div>
            <p>
              Ratio = 1000 / 4500 = <strong>0.2222x</strong>, sehingga MaxSL mengecil jadi <strong>1333 pts</strong>{" "}
              dan lot naik jadi <strong>0.23</strong>. Karena jarak ke LL (3000) &gt; 1333, LL diabaikan dan SL dipotong
              tepat di <strong>986.67 (1333 pts)</strong> agar risiko tetap ~300 USD.
            </p>
          </div>
        </div>
      </div>

      <div className="glass-card relative overflow-hidden p-5">
        <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-amber)] to-[var(--neon-ruby)]" />
        <SectionHeading
          icon={TrendingUp}
          title="Dynamic Trailing — 3 Tahap"
          subtitle="Perilaku SL/TP seiring harga bergerak menuju profit"
          accent="amber"
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {[
            {
              title: "Tahap 1 — Awal",
              body: "SL tetap di swing terdekat. TP awal 6000 poin dari entry. Posisi baru pada bar berjalan tidak di-trail.",
              accent: "blue" as AccentKey,
            },
            {
              title: "Tahap 2 — Trail Aktif",
              body: "SL digeser mendekat sejauh TrailingDistance (6000 poin x ratio) dari harga pasar, one-way ratchet.",
              accent: "amber" as AccentKey,
            },
            {
              title: "Tahap 3 — TP Expansion",
              body: "Bila harga <= 2000 poin x ratio dari TP, TP diperluas ke harga + 4000 poin x ratio agar profit berlanjut.",
              accent: "emerald" as AccentKey,
            },
          ].map((s) => (
            <div
              key={s.title}
              className="rounded-xl border p-3.5 transition-transform hover:-translate-y-0.5"
              style={{
                background: `rgba(${ACCENT_RGB[s.accent]}, 0.06)`,
                borderColor: `rgba(${ACCENT_RGB[s.accent]}, 0.25)`,
              }}
            >
              <div className="mb-1 font-bold text-[12px]" style={{ color: ACCENT_VAR[s.accent] }}>
                {s.title}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{s.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ParameterTable() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("Semua");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PARAMETERS.filter((p) => {
      const matchCat = category === "Semua" || p.category === category;
      const matchQuery =
        q === "" ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.value.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [query, category]);

  return (
    <div className="glass-card relative overflow-hidden p-5">
      <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-cyan)] to-[var(--neon-purple)]" />
      <SectionHeading
        icon={SlidersHorizontal}
        title="Tabel Parameter Input"
        subtitle="Cari berdasarkan nama, nilai, atau deskripsi parameter"
        accent="cyan"
        badge={`${PARAMETERS.length} PARAM`}
      />

      <div className="mb-3.5 flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={14}
            className="absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-tertiary)]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari parameter (mis. LotSize, trailing, session)..."
            className="w-full rounded-lg border border-[rgba(var(--neon-blue-rgb),0.2)] bg-white/70 py-2 pr-3 pl-9 text-[12px] text-[var(--text-primary)] transition-all placeholder:text-[var(--text-tertiary)] focus:border-[var(--neon-blue)] focus:outline-none focus:ring-2 focus:ring-[rgba(var(--neon-blue-rgb),0.12)]"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="cursor-pointer rounded-lg border border-[rgba(var(--neon-blue-rgb),0.2)] bg-white/70 px-3 py-2 font-medium text-[12px] text-[var(--text-primary)] focus:border-[var(--neon-blue)] focus:outline-none"
        >
          <option value="Semua">Semua Kategori</option>
          {PARAMETER_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200/80">
        <div className="grid grid-cols-12 gap-2 border-slate-200/80 border-b bg-[rgba(var(--neon-blue-rgb),0.06)] px-3 py-2 font-bold text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
          <div className="col-span-4">Parameter</div>
          <div className="col-span-2">Default</div>
          <div className="col-span-2">Kategori</div>
          <div className="col-span-4">Deskripsi</div>
        </div>
        <div className="max-h-[420px] divide-y divide-slate-200/60 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-[12px] text-[var(--text-tertiary)]">
              Tidak ada parameter yang cocok.
            </div>
          ) : (
            filtered.map((p) => (
              <div
                key={p.name}
                className="grid grid-cols-12 gap-2 px-3 py-2 transition-colors hover:bg-[rgba(var(--neon-blue-rgb),0.04)]"
              >
                <div className="col-span-4 break-all font-mono font-semibold text-[11px] text-[var(--text-primary)]">
                  {p.name}
                </div>
                <div className="col-span-2 font-bold font-mono text-[11px] text-[var(--neon-emerald)]">{p.value}</div>
                <div className="col-span-2 font-medium text-[10.5px] text-[var(--text-tertiary)]">{p.category}</div>
                <div className="col-span-4 text-[11px] text-[var(--text-secondary)] leading-snug">{p.description}</div>
              </div>
            ))
          )}
        </div>
      </div>
      <div className="mt-2 text-right font-mono text-[10px] text-[var(--text-muted)]">
        Menampilkan {filtered.length} dari {PARAMETERS.length} parameter
      </div>
    </div>
  );
}

function OtherTab() {
  return (
    <div className="space-y-6">
      <ParameterTable />

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {/* State Resume */}
        <div className="glass-card relative overflow-hidden p-5">
          <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-purple)] to-[var(--neon-blue)]" />
          <SectionHeading icon={Database} title="State Resume" subtitle={STATE_RESUME.fileName} accent="purple" />
          <ul className="mb-3 space-y-1.5">
            {STATE_RESUME.content.map((c) => (
              <li key={c} className="flex items-start gap-2 text-[11.5px] text-[var(--text-secondary)] leading-snug">
                <ChevronRight size={12} className="mt-0.5 flex-shrink-0 text-[var(--neon-purple)]" aria-hidden="true" />
                <span>{c}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1.5 text-[11px] text-[var(--text-tertiary)]">
            <div className="flex items-start gap-2">
              <Clock size={12} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
              <span>{STATE_RESUME.frequency}</span>
            </div>
            <div className="flex items-start gap-2">
              <Info size={12} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
              <span>{STATE_RESUME.loaderLogic}</span>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 border-slate-200/70 border-t pt-2.5">
            <span className="font-mono text-[10px] text-[var(--text-muted)]">{STATE_RESUME.saveLine}</span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">{STATE_RESUME.loadLine}</span>
          </div>
        </div>

        {/* Session & DST */}
        <div className="glass-card relative overflow-hidden p-5">
          <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-amber)] to-[var(--neon-cyan)]" />
          <SectionHeading
            icon={Clock}
            title="Sesi & DST"
            subtitle="Window sesi dalam server time (GMT+2 / GMT+3 saat DST)"
            accent="amber"
          />
          <div className="mb-3 space-y-1.5">
            {SESSION_WINDOWS.map((s) => (
              <div
                key={s.name}
                className="flex items-center justify-between rounded-lg border border-slate-200/70 bg-white/50 px-2.5 py-1.5"
              >
                <span className="font-bold text-[11px]" style={{ color: ACCENT_VAR[s.accent] }}>
                  {s.name}
                </span>
                <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">{s.hours}</span>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-[rgba(217,119,6,0.2)] bg-[rgba(var(--neon-amber-rgb,217,119,6),0.06)] p-2.5">
            <div className="mb-1 font-bold font-mono text-[10px] text-[var(--neon-amber)]">
              DST — {DST_RULE.enabled}
            </div>
            <p className="text-[10.5px] text-[var(--text-secondary)] leading-snug">{DST_RULE.normalization}</p>
          </div>
        </div>
      </div>

      {/* CSV Export */}
      <div className="glass-card relative overflow-hidden p-5">
        <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-emerald)] to-[var(--neon-blue)]" />
        <SectionHeading
          icon={FileSpreadsheet}
          title="Export CSV"
          subtitle="Rolling export tiap candle M15 close dan saat OnDeinit / OnTester"
          accent="emerald"
          badge={`${CSV_OUTPUTS.length} FILE`}
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {CSV_OUTPUTS.map((csv) => (
            <div key={csv.file} className="rounded-xl border border-slate-200/70 bg-white/50 p-3">
              <div className="mb-0.5 break-all font-bold font-mono text-[11px] text-[var(--neon-blue)]">{csv.file}</div>
              <p className="mb-1.5 text-[11px] text-[var(--text-secondary)] leading-snug">{csv.purpose}</p>
              <div className="flex flex-wrap gap-1">
                {csv.columns.slice(0, 8).map((col) => (
                  <span
                    key={col}
                    className="rounded border border-[rgba(var(--neon-blue-rgb),0.15)] bg-[rgba(var(--neon-blue-rgb),0.07)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-tertiary)]"
                  >
                    {col}
                  </span>
                ))}
                {csv.columns.length > 8 ? (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-muted)]">
                    +{csv.columns.length - 8}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-[rgba(var(--neon-cyan-rgb),0.25)] bg-[rgba(37,99,235,0.05)] p-3">
          <div className="mb-1 flex items-center gap-2">
            <Gauge size={13} className="text-[var(--neon-cyan)]" aria-hidden="true" />
            <span className="font-bold text-[12px] text-[var(--text-primary)]">{SPREAD_TRACKING.title}</span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{SPREAD_TRACKING.detail}</p>
          <div className="mt-1.5 font-mono text-[10px] text-[var(--text-muted)]">{SPREAD_TRACKING.lineRef}</div>
        </div>
      </div>

      {/* PnL note */}
      <div className="glass-chip flex items-start gap-2.5 rounded-xl border border-[rgba(var(--neon-blue-rgb),0.2)] p-3.5">
        <TrendingDown size={15} className="mt-0.5 flex-shrink-0 text-[var(--neon-ruby)]" aria-hidden="true" />
        <p className="text-[11.5px] text-[var(--text-secondary)] leading-snug">
          Pelaporan PnL finansial selalu merujuk pada{" "}
          <span className="font-bold font-mono text-[var(--text-primary)]">Net_Profit</span> (profit + commission +
          swap) dan{" "}
          <span className="font-bold font-mono text-[var(--text-primary)]">Modal Awal + Akumulasi Net_Profit</span>,
          bukan profit kotor.
        </p>
      </div>
    </div>
  );
}

export default function StrategyGuide() {
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [zoomItem, setZoomItem] = useState<ZoomPayload | null>(null);

  return (
    <div
      style={{
        background: "var(--bg-deepspace)",
        minHeight: "100vh",
        width: "100%",
        position: "relative",
        overflowX: "auto",
        overflowY: "auto",
      }}
    >
      {/* Ambient radial glow layer */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          zIndex: 1,
          background:
            "radial-gradient(ellipse 80% 55% at 20% 0%, rgba(59, 130, 246, 0.15), transparent 60%), radial-gradient(ellipse 70% 50% at 85% 10%, rgba(139, 92, 246, 0.15), transparent 60%), radial-gradient(ellipse 60% 45% at 55% 100%, rgba(16, 185, 129, 0.1), transparent 60%)",
        }}
      />

      {/* Main content */}
      <div
        className="relative"
        style={{
          width: "100%",
          paddingLeft: "var(--sidebar-offset, 250px)",
          transition: "padding-left 0.3s cubic-bezier(0.22, 1, 0.36, 1)",
          minHeight: "100vh",
          zIndex: 2,
        }}
      >
        <div className="mx-auto w-full max-w-[1920px] px-4 py-6 sm:px-6 md:px-8 xl:px-12">
          {/* Page Header */}
          <div className="glass-card relative mb-5 overflow-hidden p-5 sm:p-6">
            <div className="absolute top-0 right-0 left-0 h-[4px] bg-gradient-to-r from-[var(--neon-cyan)] via-[var(--neon-blue)] to-[var(--neon-purple)]" />
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3.5">
                <div
                  className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl border border-[rgba(var(--neon-cyan-rgb),0.35)]"
                  style={{
                    background: "rgba(var(--neon-cyan-rgb), 0.12)",
                    boxShadow: "0 0 22px rgba(var(--neon-cyan-rgb), 0.15)",
                  }}
                >
                  <BookOpen size={24} className="text-[var(--neon-cyan)]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h1 className="font-bold text-[24px] text-[var(--text-primary)] leading-none tracking-tight sm:text-[32px] lg:text-[36px]">
                      Vibranium Guide
                    </h1>
                    <span className="rounded-lg border border-[rgba(var(--neon-cyan-rgb),0.32)] bg-[rgba(var(--neon-cyan-rgb),0.1)] px-2.5 py-1 font-bold font-mono text-[11px] text-[var(--neon-cyan)]">
                      {EA_META.version}
                    </span>
                  </div>
                  <p className="text-[var(--text-tertiary)] text-sm">
                    Cara kerja lengkap EA <span className="font-mono text-[var(--text-secondary)]">{EA_META.file}</span>{" "}
                    &bull; {EA_META.instrument} &bull; {EA_META.timeframes}
                  </p>
                </div>
              </div>

              {/* Quick jump chips */}
              <div className="flex flex-wrap gap-1.5">
                {TABS.map((tab) => {
                  const Icon = TAB_ICONS[tab.key];
                  const active = activeTab === tab.key;
                  return (
                    <button
                      type="button"
                      key={`jump-${tab.key}`}
                      onClick={() => setActiveTab(tab.key)}
                      className={cn(
                        "flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-bold text-[11px] transition-all duration-200",
                        active
                          ? "border-[var(--neon-blue)] text-white"
                          : "border-[rgba(var(--neon-blue-rgb),0.22)] bg-white/60 text-[var(--text-secondary)] hover:border-[var(--neon-blue)] hover:text-[var(--neon-blue)]",
                      )}
                      style={active ? { background: "var(--white-gradient-btn)" } : undefined}
                    >
                      <Icon size={12} aria-hidden="true" />
                      <span className="hidden sm:inline">{tab.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="glass-card mb-5 flex flex-wrap gap-1.5 p-1.5">
            {TABS.map((tab) => {
              const Icon = TAB_ICONS[tab.key];
              const active = activeTab === tab.key;
              return (
                <button
                  type="button"
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    "flex min-w-[130px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2.5 font-bold text-[12px] transition-all duration-200",
                    active
                      ? "text-white shadow-md"
                      : "text-[var(--text-secondary)] hover:bg-[rgba(var(--neon-blue-rgb),0.08)] hover:text-[var(--neon-blue)]",
                  )}
                  style={
                    active
                      ? {
                          background: "var(--white-gradient-btn)",
                          boxShadow: "0 6px 18px -6px rgba(var(--neon-blue-rgb), 0.5)",
                        }
                      : undefined
                  }
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab description */}
          <div className="mb-4 flex items-center gap-2 px-1">
            <span className="h-1 w-6 rounded-full bg-[var(--neon-cyan)]" />
            <span className="font-medium text-[11.5px] text-[var(--text-tertiary)]">
              {TABS.find((t) => t.key === activeTab)?.description}
            </span>
          </div>

          {/* Tab Content */}
          <div>
            {activeTab === "overview" ? <OverviewTab /> : null}
            {activeTab === "structure" ? <StructureTab onZoom={setZoomItem} /> : null}
            {activeTab === "execution" ? <ExecutionTab onZoom={setZoomItem} /> : null}
            {activeTab === "risk" ? <RiskTab onZoom={setZoomItem} /> : null}
            {activeTab === "other" ? <OtherTab /> : null}
          </div>

          {zoomItem ? (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-label={zoomItem.title}
              onClick={() => setZoomItem(null)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setZoomItem(null);
              }}
            >
              <div
                className="glass-card relative w-full max-w-4xl overflow-hidden p-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="font-bold text-[var(--text-primary)] text-sm">{zoomItem.title}</h4>
                  <button
                    type="button"
                    onClick={() => setZoomItem(null)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    aria-label="Tutup preview"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
                <img
                  src={zoomItem.src}
                  alt={zoomItem.title}
                  className="max-h-[75vh] w-full rounded-xl border border-slate-200 object-contain"
                />
              </div>
            </div>
          ) : null}

          <MT5Footer />
        </div>
      </div>
    </div>
  );
}

//+------------------------------------------------------------------+
//| Vibranium Blueprint — Data terstruktur hasil bedah               |
//| Sumber asli: Other/Strategy_gold/Dev_Bot_v14_Vibranium.cs (9.844)  |
//| Semua angka, aturan, dan nomor baris mengacu langsung ke kode EA. |
//+------------------------------------------------------------------+

export type AccentKey = "blue" | "cyan" | "emerald" | "amber" | "ruby" | "purple";

export type TabKey = "overview" | "structure" | "execution" | "risk" | "other";

export interface PipelineStep {
  step: number;
  title: string;
  subtitle: string;
  detail: string;
  accent: AccentKey;
  lineRef: string;
}

export interface RuleCard {
  id: string;
  title: string;
  summary: string;
  points: string[];
  accent: AccentKey;
  lineRef: string;
}

export interface FilterSpec {
  order: number;
  name: string;
  param: string;
  defaultValue: "ON" | "OFF";
  enabled: boolean;
  rule: string;
  rejectReason: string;
  lineRef: string;
}

export interface ParameterItem {
  name: string;
  value: string;
  category: string;
  description: string;
}

export interface CsvOutputSpec {
  file: string;
  purpose: string;
  columns: string[];
}

export interface TabDefinition {
  key: TabKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const EA_META = {
  name: "Dev_Bot_v14_Vibranium",
  file: "Dev_Bot_v14_Vibranium.cs",
  totalLines: 9844,
  instrument: "XAUUSD",
  timeframes: "M15 / H1 / H4",
  primaryTimeframe: "M15",
  version: "v14 Vibranium",
  defaultLot: "0.05",
  basePrice: "4500.0",
  magicNumber: "12345",
} as const;

export const ACCENT_VAR: Record<AccentKey, string> = {
  blue: "var(--neon-blue)",
  cyan: "var(--neon-cyan)",
  emerald: "var(--neon-emerald)",
  amber: "var(--neon-amber)",
  ruby: "var(--neon-ruby)",
  purple: "var(--neon-purple)",
};

export const ACCENT_RGB: Record<AccentKey, string> = {
  blue: "29, 78, 216",
  cyan: "37, 99, 235",
  emerald: "5, 150, 105",
  amber: "217, 119, 6",
  ruby: "220, 38, 38",
  purple: "30, 64, 175",
};

export const TABS: TabDefinition[] = [
  {
    key: "overview",
    label: "Overview",
    shortLabel: "Overview",
    description: "Ringkasan EA dan alur pipeline OnInit / OnTick",
  },
  {
    key: "structure",
    label: "1. Structure",
    shortLabel: "Structure",
    description: "Penentuan market structure HH/LL, CHoCH, BoS, dan EMA",
  },
  {
    key: "execution",
    label: "2. Eksekusi & Filter",
    shortLabel: "Eksekusi",
    description: "Aturan eksekusi dan 5 gate filter entry berurutan",
  },
  {
    key: "risk",
    label: "3. Risk & Exit",
    shortLabel: "Risk",
    description: "Dynamic scaling, SL/TP, trailing 3 tahap, dan aturan exit",
  },
  {
    key: "other",
    label: "4. Parameter & Lainnya",
    shortLabel: "Parameter",
    description: "Tabel parameter, state resume, sesi/DST, dan export CSV",
  },
];

//+------------------------------------------------------------------+
//| PIPELINE — alur eksekusi utama dari bar baru sampai close          |
//+------------------------------------------------------------------+
export const PIPELINE: PipelineStep[] = [
  {
    step: 1,
    title: "Bar M15 Baru",
    subtitle: "OnTick — deteksi pergantian bar",
    detail:
      "OnTick membandingkan time bar M15 terkini. Bila masih bar yang sama, keluar lebih awal. Pengecekan hanya terjadi sekali per bar M15.",
    accent: "cyan",
    lineRef: "OnTick baris 9755-9776",
  },
  {
    step: 2,
    title: "Deteksi HH / LL",
    subtitle: "Swing pivot WindowSize = 25",
    detail:
      "Scan pivot high (HH) dan pivot low (LL) dengan window simetris 25 candle M15. Kandidat divalidasi sebagai accepted level sebelum bisa dipakai.",
    accent: "blue",
    lineRef: "DetectAndDraw_M15 baris 5863+",
  },
  {
    step: 3,
    title: "CHoCH / BoS",
    subtitle: "Change of Character & Break of Structure",
    detail:
      "Close yang menembus HH accepted memicu CHoCH Bullish. BoS terjadi bila close menembus post-ChoCH HH/LL, dibatasi MaxBoSCycle = 2 per siklus.",
    accent: "purple",
    lineRef: "DetectAndDraw_M15 baris 7320-7410",
  },
  {
    step: 4,
    title: "5 Gate Filter",
    subtitle: "H1 → H4 → Slope → Body → Session",
    detail:
      "Setiap sinyal melewati 5 gate berurutan. Gate pertama yang gagal menjadi reject_reason dan trade dicatat REJECTED, bukan dieksekusi.",
    accent: "amber",
    lineRef: "DetectAndDraw_M15 baris 7413-7445",
  },
  {
    step: 5,
    title: "Kalkulasi Lot / SL / TP",
    subtitle: "Price-Ratio Dynamic Scaling",
    detail:
      "Lot dan jarak SL/TP diskalakan proporsional terhadap harga emas. ratio = harga / 4500, lot = LotSize / ratio (minimum 0.01).",
    accent: "emerald",
    lineRef: "GetScaledLotSize_M15 baris 2343-2350",
  },
  {
    step: 6,
    title: "Order & Trailing",
    subtitle: "Entry lalu Dynamic Trailing Stop",
    detail:
      "Order dikirim via CTrade. Setiap bar M15, ApplyTrailingStop_M15 menggeser SL searah (one-way ratchet) dan memperluas TP saat harga mendekat.",
    accent: "blue",
    lineRef: "ApplyTrailingStop_M15 baris 4950-5149",
  },
  {
    step: 7,
    title: "Close & Export",
    subtitle: "Exit rules lalu CSV",
    detail:
      "Posisi ditutup karena SL/TP, 3 BoS searah, atau batas hold 24 jam. Setiap candle close, seluruh CSV di-export dan state disimpan.",
    accent: "ruby",
    lineRef: "CheckTradeClosure_M15 baris 5193+ / ExportAllData 1274",
  },
];

//+------------------------------------------------------------------+
//| LIFECYCLE — OnInit / OnTick / OnDeinit / OnTester                  |
//+------------------------------------------------------------------+
export const LIFECYCLE: RuleCard[] = [
  {
    id: "lifecycle-init",
    title: "OnInit — Inisialisasi",
    summary: "Menyiapkan EMA di 6 timeframe, mengembalikan state sesi sebelumnya, lalu memindai histori.",
    points: [
      "Membuat handle EMA200 untuk M1, M5, M15, M30, H1 dan EMA200 H4 (baris 3881-3923).",
      "ChartIndicatorAdd untuk EMA M15, H1, dan H4 agar garis tampil di chart (baris 3925-3927).",
      "MagicNumber 12345 dipasang ke objek CTrade; log CTrade mengikuti EnableSystemTradeLogs_M15 (baris 3929-3939).",
      "Hanya LIVE: LoadMarketStructureState lalu LoadLLHHBOSDataToArrays (baris 3958-3980).",
      "BackfillOnLoad_M15 true → WarmUp_M15(200) memindai 200 candle histori (baris 3983-3984).",
      "ExportLLHHBOSToCSV lalu RedrawVisualsFromCSV menggambar ulang semua HH/LL/CHoCH/BoS (baris 3994-4000).",
    ],
    accent: "cyan",
    lineRef: "OnInit baris 3879-4010",
  },
  {
    id: "lifecycle-tick",
    title: "OnTick — Loop Utama",
    summary: "Setiap tick memperbarui sesi dan spread, lalu saat bar M15 baru memproses struktur dan exit.",
    points: [
      "UpdateSessionZoneTracking dan TrackDynamicSpread_M15 dijalankan setiap tick (baris 9736-9737).",
      "Visual sesi di-throttle 1 menit sekali agar backtest tidak lag (baris 9739-9747).",
      "Setiap tick: CheckTradeClosure_M15 untuk posisi BUY/SELL aktif dan 10 slot array (baris 9751-9761).",
      "Bila EnableTrailingStop_M15: ApplyTrailingStop_M15 dan CheckTrailingReset_M15 (baris 9763-9768).",
      "Saat bar M15 baru: baca EMA200 M15 lalu DetectAndDraw_M15 (baris 9788-9798).",
      "Hanya LIVE: setiap candle close memanggil ExportAllData dan SaveMarketStructureState (baris 9805-9811).",
      "Periode H1 hanya membaca EMA200 H1; DetectAndDraw_H1 dinonaktifkan (baris 9814-9842).",
    ],
    accent: "blue",
    lineRef: "OnTick baris 9731-9844",
  },
  {
    id: "lifecycle-deinit",
    title: "OnDeinit & OnTester — Penutupan",
    summary: "Menutup sesi dengan export lengkap, menyimpan state, dan mengembalikan Net_Profit ke Strategy Tester.",
    points: [
      "OnDeinit menampilkan statistik lalu memanggil SetExportDate dan ExportAllData di semua mode (baris 4855-4874).",
      "OnDeinit menyimpan state hanya pada LIVE trading (baris 4877-4883).",
      "OnTester mengekspor data pada single backtest, lalu mengembalikan total Net_Profit sebagai kriteria kustom (baris 4921-4945).",
      "Net_Profit = akumulasi profit + commission + swap dari trade berstatus EXECUTED (baris 4934-4941).",
    ],
    accent: "purple",
    lineRef: "OnDeinit 4830 / OnTester 4921",
  },
];

//+------------------------------------------------------------------+
//| STRUCTURE — HH/LL, CHoCH, BoS, EMA, WarmUp                         |
//+------------------------------------------------------------------+
export const STRUCTURE_RULES: RuleCard[] = [
  {
    id: "struct-pivot",
    title: "Swing Pivot HH / LL",
    summary: "HH adalah high yang lebih tinggi dari seluruh high dalam window; LL adalah cerminannya.",
    points: [
      "WindowSize_M15 = 25 candle untuk M15, WindowSize_H1 = 15 candle untuk H1.",
      "HH valid bila high bar[i] >= semua high dalam 25 bar ke kiri dan ke kanan.",
      "LL valid bila low bar[i] <= semua low dalam 25 bar ke kiri dan ke kanan.",
      "Window asimetris dipakai untuk Lower High pasca-BoS bearish dan Higher Low pasca-BoS bullish: kiri mulai dari level acuan, kanan tetap 25 bar.",
      "Level yang lolos validasi disimpan sebagai lastAcceptedHH_M15 / lastAcceptedLL_M15.",
      "Setiap pivot digambar sebagai zona rectangle dengan ZoneLength_M15 = 100 candle.",
    ],
    accent: "blue",
    lineRef: "DetectAndDraw_M15 baris 6150-6235",
  },
  {
    id: "struct-choch",
    title: "CHoCH — Change of Character",
    summary: "Pembalikan arah ketika close menembus HH/LL accepted, dengan buffer kecil.",
    points: [
      "CHoCH Bullish: close bar[1] menembus lastAcceptedHH_M15. Referensi LL diambil dari low terendah antara HH yang ditembus dan candle break (preChochLL).",
      "CHoCH Bearish: close bar[1] < lastAcceptedLL_M15 - 5 x _Point (buffer 5 poin).",
      "Saat CHoCH Bullish dikonfirmasi, chochBullish_M15 diaktifkan dan flag BoS bearish direset (baris 7372-7409).",
      "CHoCH menjadi sinyal entry pertama bila EnableCHoCHEntry_M15 aktif.",
      "Level CHoCH disimpan ke array dengan tipe CHoCH dan status Confirmed.",
    ],
    accent: "purple",
    lineRef: "DetectAndDraw_M15 baris 7320-7409",
  },
  {
    id: "struct-bos",
    title: "BoS — Break of Structure",
    summary: "Kelanjutan tren ketika close menembus post-ChoCH high/low, dibatasi 2 siklus.",
    points: [
      "BoS Bullish terjadi bila close menembus postChoCH_HH_M15 setelah CHoCH Bullish.",
      "BoS Bearish terjadi bila close < postChoCH_LL_M15 - 50 x _Point (buffer 50 poin).",
      "MaxBoSCycle_M15 = 2 membatasi jumlah entry BoS berulang per siklus tren.",
      "Counter siklus per arah: bosCycleBuy_M15 dan bosCycleSell_M15.",
      "BoS memicu entry bila EnableBoSEntry_M15 aktif dan siklus belum habis.",
      "BoS juga menjadi sumber exit: 3 BoS searah sejak entry memicu 3_BOS_EXIT.",
    ],
    accent: "amber",
    lineRef: "DetectAndDraw_M15 baris 8067-8100",
  },
  {
    id: "struct-ema",
    title: "EMA200 Multi-Timeframe",
    summary: "EMA200 M15 sebagai arah dasar, EMA200 H1 dan H4 sebagai konfirmasi tren.",
    points: [
      "MovingPeriod_M15 = 200 dan MovingPeriod_H1 = 200, dihitung pada harga close.",
      "Entry BUY CHoCH mensyaratkan rates_M15[0].close > ema200_M15 (baris 7415).",
      "EMA200 H1: close H1 harus di atas EMA (BUY) atau di bawah EMA (SELL).",
      "EMA200 H4: dipakai sebagai filter tren utama dengan gap threshold.",
      "EnableDrawLines_H1 = false menyembunyikan garis H1, tetapi logika EMA200 H1 tetap jalan.",
      "MaxLineLengthBars = 50 membatasi panjang garis HH/LL yang digambar.",
    ],
    accent: "cyan",
    lineRef: "Parameter 1835-1838 / 2124-2127 / 2465-2467",
  },
  {
    id: "struct-warmup",
    title: "WarmUp & Backfill",
    summary: "Memindai histori saat EA dimuat agar struktur tidak mulai dari nol.",
    points: [
      "BackfillOnLoad_M15 = true dan WarmupBars_M15 = 200.",
      "WarmUp_M15 memindai minimal max(200, WindowSize x 2 + 50) bar (baris 8482).",
      "Bila ada state resume, bar sebelum waktu terakhir diproses dilewati untuk mencegah duplikasi (baris 8509-8517).",
      "WarmUp memanggil DetectAndDraw_M15 dengan mode backfill = true.",
      "WarmUp H1 tersedia (WarmUp_H1) namun pemanggilan di OnInit dinonaktifkan (baris 3986-3988).",
    ],
    accent: "emerald",
    lineRef: "WarmUp_M15 baris 8475-8544",
  },
];

//+------------------------------------------------------------------+
//| EXECUTION — gate filter & rumus entry                              |
//+------------------------------------------------------------------+
export const ENTRY_FILTERS: FilterSpec[] = [
  {
    order: 1,
    name: "H1 EMA200 Filter",
    param: "—",
    defaultValue: "ON",
    enabled: true,
    rule: "BUY: close H1 > EMA200 H1. SELL: close H1 < EMA200 H1.",
    rejectReason: "H1 EMA200 Filter",
    lineRef: "IsH1ConfirmedBullish baris 5517",
  },
  {
    order: 2,
    name: "H4 EMA Filter",
    param: "EnableH4EMAFilter",
    defaultValue: "ON",
    enabled: true,
    rule: "BUY: close H4 > EMA H4 + gap. SELL: close H4 < EMA H4 - gap. gap = max(EMA x 0.0025, 500 poin).",
    rejectReason: "H4 EMA Filter",
    lineRef: "IsH4ConfirmedBullish baris 5566",
  },
  {
    order: 3,
    name: "EMA200 Slope Filter",
    param: "EnableEMASlopeFilter",
    defaultValue: "ON",
    enabled: true,
    rule: "BUY: EMA200 M15 bar[1] > bar[2]. SELL: EMA200 M15 bar[1] < bar[2].",
    rejectReason: "EMA Slope Filter",
    lineRef: "IsEMATrendingUp_M15 baris 5485",
  },
  {
    order: 4,
    name: "Bar Body Ratio Filter",
    param: "EnableBodyRatioFilter",
    defaultValue: "OFF",
    enabled: false,
    rule: "bodyRatio = |close-open| / (high-low). Lolos bila >= effectiveMinBR (default MinBodyRatio 0.40).",
    rejectReason: "Body Ratio Filter",
    lineRef: "IsCandleStrong baris 5644",
  },
  {
    order: 5,
    name: "Session Filter",
    param: "EnableSessionFilter",
    defaultValue: "OFF",
    enabled: false,
    rule: "Menolak entry hanya pada sesi Asia jam 01:00 server. Selain itu selalu diizinkan.",
    rejectReason: "Session Filter",
    lineRef: "IsSessionAllowedForEntry baris 5797",
  },
];

export const ENTRY_RULES: RuleCard[] = [
  {
    id: "entry-trigger",
    title: "Trigger Entry",
    summary: "Entry hanya pada CHoCH atau BoS terkonfirmasi, dan hanya sekali per sinyal.",
    points: [
      "EnableCHoCHEntry_M15 = true: entry saat CHoCH terkonfirmasi.",
      "EnableBoSEntry_M15 = true: entry saat BoS terkonfirmasi.",
      "BUY CHoCH butuh syarat tambahan rates_M15[0].close > ema200_M15.",
      "hasEnteredCHoCHBuy_M15 mencegah entry CHoCH ganda dalam satu siklus.",
      "Entry price = rates_M15[1].close + 3 x _Point (baris 7449).",
      "Order dikirim dengan CTrade.Buy / CTrade.Sell beserta SL dan TP.",
    ],
    accent: "emerald",
    lineRef: "DetectAndDraw_M15 baris 7412-7527",
  },
  {
    id: "entry-reject",
    title: "Pencatatan Reject",
    summary: "Sinyal gagal tetap dicatat ke database backtest agar dapat diaudit.",
    points: [
      "RecordRejectedToBacktestTrades menyimpan trade berstatus REJECTED (baris 400).",
      "reject_reason diisi nama gate yang gagal, misalnya 'CHoCH H4 EMA Filter'.",
      "Untuk reject CHoCH, alasan diberi prefix 'CHoCH ' (baris 7535).",
      "Status EXECUTED dipakai untuk trade yang benar-benar dibuka.",
      "Seluruh reject ikut ter-export ke kolom Status dan Reject_Reason di CSV.",
    ],
    accent: "ruby",
    lineRef: "RecordRejectedToBacktestTrades baris 400-460",
  },
  {
    id: "entry-size",
    title: "Perhitungan SL / TP Entry",
    summary: "SL diletakkan di swing terdekat dengan batas max/min yang diskalakan.",
    points: [
      "dynamicSL BUY = preChochLL_M15 bila ada, jika tidak lastAcceptedLL_M15.",
      "maxSLDistance = DefaultSL_Buy_M15 x ratio x _Point; minSLDistance = MinSL x ratio x _Point.",
      "Bila jarak ke LL > max: SL = entry - maxSLDistance (Zona 3, dipotong).",
      "Jika tidak: SL = dynamicSL - SL_Buffer x ratio x _Point, lalu di-clamp antara min dan max (Zona 1/2).",
      "TP BUY = entry + DefaultTP_Buy_M15 x ratio x _Point (baris 7484).",
      "Lot dihitung GetScaledLotSize_M15 dengan batas minimum 0.01.",
    ],
    accent: "cyan",
    lineRef: "DetectAndDraw_M15 baris 7452-7486",
  },
];

//+------------------------------------------------------------------+
//| RISK — scaling, trailing, exit                                     |
//+------------------------------------------------------------------+
export const RISK_RULES: RuleCard[] = [
  {
    id: "risk-scaling",
    title: "Price-Ratio Dynamic Scaling",
    summary: "Lot dan jarak SL/TP menyesuaikan harga emas agar risiko nominal tetap stabil.",
    points: [
      "EnablePriceRatioScaling_M15 = true, BaseReferencePrice_M15 = 4500.0.",
      "ratio = currentPrice / 4500.",
      "scaledLot = max(0.01, LotSize_M15 / ratio), dibulatkan 2 desimal (baris 2343-2350).",
      "Contoh harga 4500: ratio = 1.0, lot tetap 0.05.",
      "Contoh harga 5000: ratio = 1.111, lot = 0.05 / 1.111 = 0.045 → 0.05 setelah normalisasi minimum.",
      "Contoh harga 4000: ratio = 0.889, lot = 0.05 / 0.889 = 0.056.",
    ],
    accent: "emerald",
    lineRef: "GetScaledLotSize_M15 baris 2343",
  },
  {
    id: "risk-sltp",
    title: "SL / TP Awal",
    summary: "Jarak awal default 6000 poin, dengan minimum 3000 dan buffer 2000 poin.",
    points: [
      "DefaultSL_Buy_M15 = DefaultTP_Buy_M15 = 6000 poin (60 USD pada base 4500).",
      "DefaultSL_Sell_M15 = DefaultTP_Sell_M15 = 6000 poin.",
      "MinSL_Points_M15 = 3000 poin (30 USD pada base 4500).",
      "SL_Buffer_Points_M15 = 2000 poin di luar swing LL/HH.",
      "Semua jarak dikalikan ratio harga sebelum dikonversi ke _Point.",
      "Pada XAUUSD _Point = 0.01 sehingga 6000 poin = 60.00 harga.",
    ],
    accent: "blue",
    lineRef: "Parameter 2292-2298",
  },
  {
    id: "risk-trailing",
    title: "Dynamic Trailing Stop",
    summary: "SL digeser searah (one-way ratchet) dan TP diperluas saat harga mendekati target.",
    points: [
      "EnableTrailingStop_M15 = true, TrailingDistance_M15 = 6000 poin.",
      "Hanya berjalan sekali per bar M15; posisi yang baru dibuka pada bar berjalan dilewati.",
      "BUY: targetSL = Bid - TrailingDistance x ratio x _Point, di-clamp antara minSL entry dan maxSL (Bid - 150 poin).",
      "One-way ratchet: SL tidak boleh mundur (BUY pakai MathMax dengan SL lama, SELL pakai MathMin).",
      "TP expansion: bila jarak ke TP <= TP_Expansion_Trigger (2000 poin x ratio), TP diperluas ke harga + TP_Expansion_Min (4000 poin x ratio).",
      "Modifikasi hanya dikirim bila selisih SL/TP >= 10 poin agar hemat request.",
      "ATR(14) dihitung sebagai konteks ekspansi TP.",
    ],
    accent: "amber",
    lineRef: "ApplyTrailingStop_M15 baris 4950-5149",
  },
  {
    id: "risk-exit",
    title: "Aturan Exit",
    summary: "Tiga jalur exit aktif: profit target USD, 3 BoS searah, dan batas hold 24 jam.",
    points: [
      "Profit Target USD: EnableProfitTargetExit_M15 = false, target 300 USD. Butuh min hold bila hold aktif.",
      "3 BoS Exit: >= 3 BoS searah sejak entry, termasuk BoS pemicu, menghasilkan close_type 3_BOS_EXIT.",
      "Max Hold: EnableHoldTimeConstraints_M15 = true, MaxHoldHours_M15 = 24 → close_type 24H_FORCE.",
      "MinHoldHours_M15 = 4 dipakai untuk validasi profit target sebelum early exit.",
      "Batas 3 BoS dihitung dengan buffer 1 bar M15 + 30 detik sebelum entry (baris 5230-5231).",
      "close_type akhir ditentukan dari DEAL_REASON: HIT_SL, HIT_TPn, PROFIT_TARGET, 24H_FORCE, 3_BOS_EXIT.",
    ],
    accent: "ruby",
    lineRef: "CheckTradeClosure_M15 baris 5193-5468",
  },
];

//+------------------------------------------------------------------+
//| PARAMETER — seluruh input EA dikelompokkan per kategori            |
//+------------------------------------------------------------------+
export const PARAMETERS: ParameterItem[] = [
  // Lot & SL/TP
  { name: "LotSize_M15", value: "0.05", category: "Lot & SL/TP", description: "Volume transaksi setiap entry." },
  { name: "DefaultSL_Buy_M15", value: "6000", category: "Lot & SL/TP", description: "Jarak SL maksimal BUY (poin)." },
  { name: "DefaultTP_Buy_M15", value: "6000", category: "Lot & SL/TP", description: "Target TP awal BUY (poin)." },
  { name: "DefaultSL_Sell_M15", value: "6000", category: "Lot & SL/TP", description: "Jarak SL maksimal SELL (poin)." },
  { name: "DefaultTP_Sell_M15", value: "6000", category: "Lot & SL/TP", description: "Target TP awal SELL (poin)." },
  { name: "MinSL_Points_M15", value: "3000", category: "Lot & SL/TP", description: "Jarak SL minimal (poin)." },
  {
    name: "SL_Buffer_Points_M15",
    value: "2000",
    category: "Lot & SL/TP",
    description: "Buffer SL di luar swing LL/HH (poin).",
  },
  { name: "MagicNumber_M15", value: "12345", category: "Lot & SL/TP", description: "ID unik transaksi EA." },
  {
    name: "MaxBoSCycle_M15",
    value: "2",
    category: "Lot & SL/TP",
    description: "Maksimal entry BoS berulang per siklus.",
  },

  // Trigger Entry
  {
    name: "EnableCHoCHEntry_M15",
    value: "true",
    category: "Trigger Entry",
    description: "Entry saat CHoCH terkonfirmasi.",
  },
  {
    name: "EnableBoSEntry_M15",
    value: "true",
    category: "Trigger Entry",
    description: "Entry saat BoS terkonfirmasi.",
  },

  // Dynamic Scaling
  {
    name: "EnablePriceRatioScaling_M15",
    value: "true",
    category: "Dynamic Scaling",
    description: "Skala lot & SL/TP proporsional harga.",
  },
  {
    name: "BaseReferencePrice_M15",
    value: "4500.0",
    category: "Dynamic Scaling",
    description: "Harga acuan baseline.",
  },

  // Trailing
  {
    name: "EnableTrailingStop_M15",
    value: "true",
    category: "Trailing Stop",
    description: "Master trailing stop dinamis.",
  },
  {
    name: "TrailingDistance_M15",
    value: "6000",
    category: "Trailing Stop",
    description: "Jarak trailing dari harga pasar (poin).",
  },
  {
    name: "TP_Expansion_Trigger_M15",
    value: "2000",
    category: "Trailing Stop",
    description: "Sisa jarak ke TP pemicu ekspansi (poin).",
  },
  {
    name: "TP_Expansion_Min_M15",
    value: "4000",
    category: "Trailing Stop",
    description: "Minimal penambahan jarak TP (poin).",
  },

  // Hold & Exit
  {
    name: "EnableHoldTimeConstraints_M15",
    value: "true",
    category: "Hold & Exit",
    description: "Aktifkan batas durasi hold posisi.",
  },
  {
    name: "MinHoldHours_M15",
    value: "4",
    category: "Hold & Exit",
    description: "Minimum hold sebelum early profit exit (jam).",
  },
  {
    name: "MaxHoldHours_M15",
    value: "24",
    category: "Hold & Exit",
    description: "Batas hold, posisi ditutup paksa (jam).",
  },
  {
    name: "EnableProfitTargetExit_M15",
    value: "false",
    category: "Hold & Exit",
    description: "Exit otomatis saat target USD tercapai.",
  },
  {
    name: "ProfitTargetExit_USD_M15",
    value: "300.0",
    category: "Hold & Exit",
    description: "Target nominal profit (USD).",
  },

  // Filter H4 & Slope
  { name: "EnableH4EMAFilter", value: "true", category: "Filter Entry", description: "Filter arah tren H4." },
  { name: "EMA_H4_Period", value: "200", category: "Filter Entry", description: "Periode EMA H4." },
  { name: "H4EMA_LogOnly", value: "false", category: "Filter Entry", description: "Catat saja tanpa memblokir entry." },
  {
    name: "EnableEMASlopeFilter",
    value: "true",
    category: "Filter Entry",
    description: "Filter kemiringan EMA200 M15.",
  },

  // Filter Body Ratio
  {
    name: "EnableBodyRatioFilter",
    value: "false",
    category: "Filter Entry",
    description: "Filter candle lemah / doji.",
  },
  {
    name: "MinBodyRatio",
    value: "0.40",
    category: "Filter Entry",
    description: "Minimal ketebalan body candle standar.",
  },
  { name: "BodyRatio_LogOnly", value: "false", category: "Filter Entry", description: "Catat saja untuk body ratio." },
  {
    name: "Enable_H4_BR_Override",
    value: "true",
    category: "Filter Entry",
    description: "Relaksasi body ratio saat H4 trending kuat.",
  },
  {
    name: "H4_MinTrend_Pct",
    value: "0.5",
    category: "Filter Entry",
    description: "Jarak min ke EMA H4 untuk relaksasi (%).",
  },
  {
    name: "H4_MaxStretch_Pct",
    value: "1.8",
    category: "Filter Entry",
    description: "Jarak max ke EMA H4 sebelum diperketat (%).",
  },
  {
    name: "H4_TrendMinBody",
    value: "0.15",
    category: "Filter Entry",
    description: "Toleransi body longgar di zona trending.",
  },
  { name: "H4_Momentum_Bars", value: "4", category: "Filter Entry", description: "Jumlah bar H4 pengecekan momentum." },

  // Session
  {
    name: "EnableSessionFilter",
    value: "false",
    category: "Session & DST",
    description: "Filter jam trading sesi tertentu.",
  },
  {
    name: "Session_LogOnly",
    value: "false",
    category: "Session & DST",
    description: "Catat saja untuk session filter.",
  },
  { name: "EnableSessionZone", value: "true", category: "Session & DST", description: "Pelacakan sesi pasar." },
  {
    name: "ShowSessionZoneVisuals",
    value: "true",
    category: "Session & DST",
    description: "Gambar kotak sesi di chart.",
  },
  { name: "ExportSessionZoneData", value: "true", category: "Session & DST", description: "Simpan data sesi ke CSV." },
  {
    name: "EnableDSTHandling",
    value: "true",
    category: "Session & DST",
    description: "Koreksi jam sesi otomatis (DST).",
  },

  // Structure
  {
    name: "WindowSize_M15",
    value: "25",
    category: "Market Structure",
    description: "Jumlah candle konfirmasi swing M15.",
  },
  { name: "ZoneLength_M15", value: "100", category: "Market Structure", description: "Panjang garis visual zona M15." },
  { name: "MovingPeriod_M15", value: "200", category: "Market Structure", description: "Periode EMA M15." },
  {
    name: "WindowSize_H1",
    value: "15",
    category: "Market Structure",
    description: "Jumlah candle konfirmasi swing H1.",
  },
  { name: "ZoneLength_H1", value: "50", category: "Market Structure", description: "Panjang garis visual zona H1." },
  { name: "MovingPeriod_H1", value: "200", category: "Market Structure", description: "Periode EMA H1." },

  // Warmup & Visual
  {
    name: "BackfillOnLoad_M15",
    value: "true",
    category: "Warmup & Visual",
    description: "Pindai histori M15 saat EA dimuat.",
  },
  {
    name: "WarmupBars_M15",
    value: "200",
    category: "Warmup & Visual",
    description: "Jumlah candle histori M15 dipindai.",
  },
  {
    name: "BackfillOnLoad_H1",
    value: "true",
    category: "Warmup & Visual",
    description: "Pindai histori H1 saat EA dimuat.",
  },
  {
    name: "WarmupBars_H1",
    value: "200",
    category: "Warmup & Visual",
    description: "Jumlah candle histori H1 dipindai.",
  },
  {
    name: "EnableDrawLines_H1",
    value: "false",
    category: "Warmup & Visual",
    description: "Tampilkan garis/zone H1 di chart.",
  },
  { name: "MaxLineLengthBars", value: "50", category: "Warmup & Visual", description: "Panjang maksimal garis HH/LL." },
  {
    name: "EnableRejectLogs",
    value: "false",
    category: "Warmup & Visual",
    description: "Log HH/LL yang direject (tracking backtest).",
  },

  // Logging
  { name: "EnableTrailingLogs_M15", value: "false", category: "Logging", description: "Rincian kalkulasi trailing." },
  {
    name: "EnableModifyLogs_M15",
    value: "false",
    category: "Logging",
    description: "Notifikasi geser SL/TP ke broker.",
  },
  { name: "EnableSystemTradeLogs_M15", value: "false", category: "Logging", description: "Log internal CTrade." },
];

export const PARAMETER_CATEGORIES = Array.from(new Set(PARAMETERS.map((p) => p.category)));

//+------------------------------------------------------------------+
//| SESSION & DST                                                      |
//+------------------------------------------------------------------+
export const SESSION_WINDOWS: { name: string; hours: string; accent: AccentKey }[] = [
  { name: "Sydney", hours: "23:00 – 00:59", accent: "purple" },
  { name: "Sydney_Tokyo_Overlap", hours: "01:00 – 07:59", accent: "cyan" },
  { name: "Asia", hours: "08:00 – 08:59", accent: "amber" },
  { name: "Tokyo_London_Overlap", hours: "09:00 – 09:59", accent: "blue" },
  { name: "London", hours: "10:00 – 13:59", accent: "emerald" },
  { name: "London_NewYork_Overlap", hours: "14:00 – 17:59", accent: "blue" },
  { name: "NewYork", hours: "18:00 – 22:59", accent: "ruby" },
  { name: "Weekend", hours: "Sabtu & Minggu", accent: "amber" },
];

export const DST_RULE = {
  enabled: "EnableDSTHandling = true",
  rule: "EU DST: mulai Minggu terakhir Maret jam 03:00 server (GMT+2 → GMT+3), berakhir Minggu terakhir Oktober jam 04:00 server.",
  normalization:
    "Saat DST aktif (GMT+3), GetEffectiveHour mengurangi 1 jam sehingga window sesi selalu konsisten dengan GMT+2 (winter).",
  lineRef: "IsServerInDST baris 1418 / GetEffectiveHour baris 1455",
};

//+------------------------------------------------------------------+
//| STATE RESUME                                                       |
//+------------------------------------------------------------------+
export const STATE_RESUME = {
  fileName: "MarketStructure_State_<symbol>_<YYYY-MM-DD>.txt",
  saveLine: "SaveMarketStructureState baris 4746",
  loadLine: "LoadMarketStructureState baris 4395",
  frequency: "Setiap candle M15 close dan saat OnDeinit (LIVE trading saja).",
  content: [
    "HH/LL accepted beserta waktunya (M15 & H1).",
    "Flag CHoCH Bullish/Bearish dan konfirmasinya.",
    "Flag BoS Bullish/Bearish dan konfirmasinya.",
    "Flag isInTrend, hhAfterChoch, llAfterBos, postChoCH_HH/LL.",
    "Counter entryCountBuy/Sell, bosCycleBuy/Sell, lastEntryTime, lastBarTime.",
  ],
  loaderLogic:
    "Loader memindai mundur dari hari ini sampai tanggal 1 bulan ini, lalu fallback ke bulan sebelumnya bila tidak ditemukan.",
};

//+------------------------------------------------------------------+
//| EXPORT CSV                                                         |
//+------------------------------------------------------------------+
export const CSV_OUTPUTS: CsvOutputSpec[] = [
  {
    file: "Backtest_Results_<symbol>_<date>.csv",
    purpose: "Seluruh trade EXECUTED dan REJECTED lengkap dengan biaya.",
    columns: [
      "Ticket",
      "Symbol",
      "Type",
      "EntryStructure",
      "CloseType",
      "EntryPrice",
      "ExitPrice",
      "SL",
      "TP",
      "Profit",
      "Spread_Cost",
      "Commission",
      "Swap",
      "Net_Profit",
      "Session",
      "Session_IsDST",
      "EntryTime",
      "ExitTime",
      "LotSize",
      "MagicNumber",
      "Timeframe",
      "Status",
      "Reject_Reason",
      "CloseReason",
    ],
  },
  {
    file: "Backtest_Summary_<symbol>_<date>.csv",
    purpose: "Ringkasan agregat hasil backtest.",
    columns: ["Total trades", "Win/Loss", "Net_Profit", "Profit factor"],
  },
  {
    file: "LLHHBOSData_<symbol>_<date>.csv",
    purpose: "Riwayat HH/LL/CHoCH/BoS dan accepted level.",
    columns: ["Time", "Type", "Direction", "Price", "Timeframe", "Status", "PreviousPrice"],
  },
  {
    file: "MarketStructure_<symbol>_<date>.csv",
    purpose: "Snapshot struktur per bar: level dan trigger.",
    columns: [
      "Time",
      "Timeframe",
      "LastAcceptedHH",
      "LastAcceptedLL",
      "EMA200",
      "CHoCH_Bullish",
      "CHoCH_Bullish_Price",
      "CHoCH_Bearish",
      "BoS_Bullish",
      "BoS_Bearish",
    ],
  },
  {
    file: "SessionZone_<symbol>_<date>.csv",
    purpose: "Data sesi pasar beserta high/low dan durasi.",
    columns: ["Time", "Session", "IsDST", "Open", "High", "Low", "Close", "Bars"],
  },
  {
    file: "MarketData_<symbol>_<TF>_<date>.csv",
    purpose: "OHLCV + EMA200 + dynamic spread untuk 8 timeframe (M1–W1).",
    columns: ["Time", "Open", "High", "Low", "Close", "Volume", "EMA200", "MaxSpread"],
  },
];

export const SPREAD_TRACKING = {
  title: "Dynamic Real-Tick Spread Tracking",
  detail:
    "TrackDynamicSpread_M15 mencatat spread maksimum per bar M15. Spread cost = spread x volume x 100, diakumulasi dari deal IN dan OUT sehingga biaya mencerminkan kondisi broker nyata.",
  lineRef: "TrackDynamicSpread_M15 baris 896",
};

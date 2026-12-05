import { useCallback } from "react";
import { useSearchParams } from "react-router";

export type Mt5Symbol = "XAUUSD" | "EURUSD";

export interface Mt5InstrumentSpec {
  symbol: Mt5Symbol;
  label: string;
  priceDecimals: number;
  priceMinMove: number;
  structurePriceTolerance: number;
}

export const MT5_INSTRUMENT_SPECS: Record<Mt5Symbol, Mt5InstrumentSpec> = {
  XAUUSD: {
    symbol: "XAUUSD",
    label: "XAUUSD (Gold)",
    priceDecimals: 2,
    priceMinMove: 0.01,
    structurePriceTolerance: 0.05,
  },
  EURUSD: {
    symbol: "EURUSD",
    label: "EURUSD (Euro/Dolar AS)",
    priceDecimals: 5,
    priceMinMove: 0.00001,
    structurePriceTolerance: 0.00005,
  },
};

export const MT5_INSTRUMENTS: ReadonlyArray<{ value: Mt5Symbol; label: string }> = [
  { value: "XAUUSD", label: MT5_INSTRUMENT_SPECS.XAUUSD.label },
  { value: "EURUSD", label: MT5_INSTRUMENT_SPECS.EURUSD.label },
];

export function normalizeMt5Symbol(raw: string | null | undefined): Mt5Symbol {
  const cleaned = (raw ?? "").trim().toUpperCase();
  if (cleaned === "EURUSD" || cleaned === "EURUSD.SML") {
    return "EURUSD";
  }
  return "XAUUSD";
}

export function useMt5Symbol() {
  const [searchParams, setSearchParams] = useSearchParams();
  const symbol = normalizeMt5Symbol(searchParams.get("symbol"));
  const spec = MT5_INSTRUMENT_SPECS[symbol];

  const setSymbol = useCallback(
    (next: Mt5Symbol) => {
      const normalized = normalizeMt5Symbol(next);
      setSearchParams(
        (prev) => {
          const updated = new URLSearchParams(prev);
          if (normalized === "XAUUSD") {
            updated.delete("symbol");
          } else {
            updated.set("symbol", normalized);
          }
          return updated;
        },
        { replace: false }
      );
    },
    [setSearchParams]
  );

  return { symbol, setSymbol, spec };
}

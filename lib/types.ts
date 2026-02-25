export interface Region {
  id: string;
  d: string;
  name: string;
  type: string;
  province: string;
  peakDecade: number | null;
  peakPop: number | null;
  latestPop: number | null;
  population: Record<string, number>;
}

export const DECADE_COLORS: Record<number, string> = {
  2020: "#08519c",
  2010: "#f4a582",
  2000: "#fdae61",
  1990: "#e6550d",
  1980: "#a50f15",
};

export const NO_DATA_COLOR = "#d0ccc5";

export function getColor(decade: number | null): string {
  if (decade == null) return NO_DATA_COLOR;
  return DECADE_COLORS[decade] ?? NO_DATA_COLOR;
}

export function fmtNum(n: number | null): string {
  if (n == null) return "N/A";
  return n.toLocaleString("en-CA");
}

export function fmtNumShort(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return Math.round(n / 1_000) + "K";
  return String(n);
}

/* ── Income types ──────────────────────────────────────── */

export interface IncomeRegion {
  id: string;
  d: string;
  name: string;
  type: string;
  province: string;
  medianIncome: number | null;
  highestIncome: number | null;
  highestYear: string | null;
  income: Record<string, number>;
  afterTax: Record<string, number>;
}

export interface IncomeBracket {
  min: number;
  max: number;
  label: string;
  color: string;
}

export const INCOME_BRACKETS: IncomeBracket[] = [
  { min: 0, max: 60000, label: "< $60K", color: "#d5efcf" },
  { min: 60000, max: 72000, label: "$60K\u2013$72K", color: "#bae4b3" },
  { min: 72000, max: 84000, label: "$72K\u2013$84K", color: "#74c476" },
  { min: 84000, max: 100000, label: "$84K\u2013$100K", color: "#31a354" },
  { min: 100000, max: 132000, label: "$100K\u2013$132K", color: "#006d2c" },
  { min: 132000, max: Infinity, label: "> $132K", color: "#00441b" },
];

export function getIncomeColor(income: number | null): string {
  if (income == null) return NO_DATA_COLOR;
  for (const b of INCOME_BRACKETS) {
    if (income >= b.min && income < b.max) return b.color;
  }
  return NO_DATA_COLOR;
}

export function fmtIncome(n: number | null): string {
  if (n == null) return "N/A";
  return "$" + n.toLocaleString("en-CA");
}

export function fmtIncomeShort(n: number): string {
  if (n >= 1_000_000) return "$" + (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return "$" + Math.round(n / 1_000) + "K";
  return "$" + String(n);
}

/* ── Politics types ────────────────────────────────────── */

export interface ElectionResult {
  w: string; // winning party key
  v: Record<string, number>; // party key → vote share (0–100)
}

export interface PoliticsRegion {
  id: string;
  d: string;
  name: string;
  type: string;
  province: string;
  elections: Record<string, ElectionResult>; // year → result
}

export const PARTY_COLORS: Record<string, string> = {
  Lib: "#d71920",
  Con: "#1a4782",
  NDP: "#f58220",
  BQ: "#33b2cc",
  Grn: "#3d9b35",
  Ref: "#00529f",
  SC: "#90bb57",
  Oth: "#999999",
};

export const PARTY_NAMES: Record<string, string> = {
  Lib: "Liberal",
  Con: "Conservative",
  NDP: "NDP",
  BQ: "Bloc Québécois",
  Grn: "Green",
  Ref: "Reform/Alliance",
  SC: "Social Credit",
  Oth: "Other",
};

export function getPartyColor(party: string | null): string {
  if (!party) return NO_DATA_COLOR;
  return PARTY_COLORS[party] ?? NO_DATA_COLOR;
}

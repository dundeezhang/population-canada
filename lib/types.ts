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

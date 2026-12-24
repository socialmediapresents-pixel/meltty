const JST = "Asia/Tokyo";
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: JST, year: "numeric", month: "2-digit", day: "2-digit" });

/** 日本時間での YYYY-MM-DD */
export function dateKey(date: Date): string {
  return dayFormat.format(date);
}

export function addDays(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthDays(monthKey: string): string[] {
  return Array.from({ length: daysInMonth(monthKey) }, (_, i) => `${monthKey}-${String(i + 1).padStart(2, "0")}`);
}

/** 実在する日付の YYYY-MM-DD か */
export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** 日本時間の今日における満年齢 */
export function ageOn(birthdate: string, now: Date): number {
  const today = dateKey(now);
  const age = Number(today.slice(0, 4)) - Number(birthdate.slice(0, 4));
  return today.slice(5) < birthdate.slice(5) ? age - 1 : age;
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("ja-JP", { timeZone: JST, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("ja-JP", { timeZone: JST, year: "numeric", month: "numeric", day: "numeric" }).format(new Date(iso));
}

/** 「たった今」「5分前」「3時間前」「2日前」の形にする */
export function formatAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "たった今";
  if (minutes < 60) return `${minutes}分前`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}時間前`;
  return `${Math.floor(minutes / 1440)}日前`;
}

/** N か月後の同じ日。その日がない月は月末にする */
export function addMonths(key: string, months: number): string {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  const month = new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 7);
  return `${month}-${String(Math.min(d, daysInMonth(month))).padStart(2, "0")}`;
}

/** YYYY-MM-DD を「2027年1月24日」の形にする */
export function formatDay(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

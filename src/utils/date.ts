const DAY_MS = 86_400_000;
const CN_WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayIso(now = new Date()): string {
  return formatIsoDate(now);
}

export function isoDateOfTs(ts: number): string {
  return formatIsoDate(new Date(ts));
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function shiftIso(iso: string, deltaDays: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + deltaDays);
  return formatIsoDate(d);
}

/** 按自然月平移，月末自动夹到目标月最后一天（1/31 + 1 月 → 2/28 或 2/29） */
export function shiftMonthIso(iso: string, deltaMonths: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const targetFirst = new Date(y, m - 1 + deltaMonths, 1);
  const lastDay = new Date(targetFirst.getFullYear(), targetFirst.getMonth() + 1, 0).getDate();
  return formatIsoDate(new Date(targetFirst.getFullYear(), targetFirst.getMonth(), Math.min(d, lastDay)));
}

export function daysFromToday(iso: string, refToday = todayIso()): number {
  const a = parseIsoDate(refToday).getTime();
  const b = parseIsoDate(iso).getTime();
  return Math.round((b - a) / DAY_MS);
}

export function formatTimeHHMM(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatTimerMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatHoursShort(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const h = minutes / 60;
  return `${h.toFixed(h >= 10 ? 0 : 1)}h`;
}

export function formatFriendlyDate(iso: string): string {
  const d = parseIsoDate(iso);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${CN_WEEKDAYS[d.getDay()]}`;
}

export function isoWeekNumber(date = new Date()): number {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
}

export function weekdayShort(iso: string): string {
  return CN_WEEKDAYS[parseIsoDate(iso).getDay()];
}

export function getWeekDates(anchorIso: string): string[] {
  const anchor = parseIsoDate(anchorIso);
  const offsetToMon = (anchor.getDay() + 6) % 7;
  const mon = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - offsetToMon);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
    return formatIsoDate(d);
  });
}

export function getMonthGrid(anchorIso: string): Array<{ date: string; inMonth: boolean }> {
  const anchor = parseIsoDate(anchorIso);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const total = Math.ceil((offset + daysInMonth) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(year, month, 1 - offset + i);
    return { date: formatIsoDate(d), inMonth: d.getMonth() === month };
  });
}

export function minutesUntilTime(hhmm: string, now = new Date()): number {
  const [h, m] = hhmm.split(':').map(Number);
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0);
  return Math.round((target.getTime() - now.getTime()) / 60_000);
}

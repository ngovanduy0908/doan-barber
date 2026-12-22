// Ngày dạng "YYYY-MM-DD" theo giờ Việt Nam, tính toán bằng UTC để không lệch múi giờ
const DAY = 86_400_000;
const parse = (d: string) => new Date(`${d}T00:00:00Z`);

export const isDate = (d: unknown): d is string =>
  typeof d === "string" && /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(+parse(d)) && fromDb(parse(d)) === d;

/** Cột DATE trong database <-> chuỗi ngày */
export const toDb = parse;
export const fromDb = (d: Date) => d.toISOString().slice(0, 10);

/** Ngày ở Việt Nam của một thời điểm (mặc định là bây giờ) */
export const vnDate = (at: Date = new Date()) => fromDb(new Date(at.getTime() + 7 * 3_600_000));
/** Giờ "HH:mm" ở Việt Nam */
export const vnTime = (at: Date) => new Date(at.getTime() + 7 * 3_600_000).toISOString().slice(11, 16);
/** Ngày + giờ Việt Nam -> thời điểm */
export const vnDateTime = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`);

export const addDays = (d: string, n: number) => fromDb(new Date(+parse(d) + n * DAY));
export const diffDays = (from: string, to: string) => Math.round((+parse(to) - +parse(from)) / DAY);
export const dateRange = (from: string, to: string) => Array.from({ length: Math.max(0, diffDays(from, to) + 1) }, (_, i) => addDays(from, i));

/** 0 = thứ 2 … 6 = chủ nhật */
export const weekday = (d: string) => (parse(d).getUTCDay() + 6) % 7;
export const mondayOf = (d: string) => addDays(d, -weekday(d));
export const isWeekend = (d: string) => weekday(d) >= 5;
export const monthOf = (d: string) => d.slice(0, 7);
/** Ngày đầu và cuối của tháng "YYYY-MM" */
export function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  return { from: `${month}-01`, to: fromDb(new Date(Date.UTC(y, m, 0))) };
}

export const WEEKDAY_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WEEKDAY_LONG = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];
/** "24/12" */
export const dayMonth = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
/** "Thứ 5, 24/12" */
export const longDay = (d: string) => `${WEEKDAY_LONG[weekday(d)]}, ${dayMonth(d)}`;

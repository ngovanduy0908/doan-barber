// Khoảng ngày của báo cáo và kỳ trước để so sánh
import { addDays, dayMonth, diffDays, isDate, mondayOf, monthBounds, monthOf } from "@/lib/dates";

export type Range = { from: string; to: string };
export const MAX_DAYS = 366;

export function presets(today: string): (Range & { key: string; label: string })[] {
  const lastMonth = monthBounds(monthOf(addDays(`${monthOf(today)}-01`, -1)));
  const day = (label: string, key: string, d: string) => ({ key, label, from: d, to: d });
  return [
    day("Hôm nay", "today", today),
    day("Hôm qua", "yesterday", addDays(today, -1)),
    { key: "week", label: "Tuần này", from: mondayOf(today), to: today },
    { key: "month", label: "Tháng này", from: `${monthOf(today)}-01`, to: today },
    { key: "last-month", label: "Tháng trước", ...lastMonth },
  ];
}

/** Đọc khoảng ngày trên địa chỉ trang; sai hoặc trống thì lấy tháng này */
export function readRange(from: unknown, to: unknown, today: string): Range {
  if (!isDate(from) || !isDate(to)) return { from: `${monthOf(today)}-01`, to: today };
  const [a, b] = from <= to ? [from, to] : [to, from];
  const end = b > today ? today : b;
  const start = a > end ? end : a;
  return { from: diffDays(start, end) >= MAX_DAYS ? addDays(end, 1 - MAX_DAYS) : start, to: end };
}

/**
 * Kỳ trước để so sánh cho công bằng:
 * - Tính từ đầu tháng: so cùng những ngày đó của tháng trước (cả tháng thì so cả tháng)
 * - Còn lại: lùi chẵn tuần, để cuối tuần so với cuối tuần
 */
export function previousRange({ from, to }: Range): Range {
  if (from.endsWith("-01") && monthOf(from) === monthOf(to) && diffDays(from, to) >= 7) {
    const prev = monthBounds(monthOf(addDays(from, -1)));
    const same = addDays(prev.from, diffDays(from, to));
    return { from: prev.from, to: to === monthBounds(monthOf(to)).to || same > prev.to ? prev.to : same };
  }
  const shift = Math.ceil((diffDays(from, to) + 1) / 7) * 7;
  return { from: addDays(from, -shift), to: addDays(to, -shift) };
}

const withYear = (d: string) => `${dayMonth(d)}/${d.slice(0, 4)}`;
export const rangeLabel = ({ from, to }: Range) => (from === to ? withYear(from) : `${from.slice(0, 4) === to.slice(0, 4) ? dayMonth(from) : withYear(from)} – ${withYear(to)}`);

export type Bucket = { label: string; title: string; from: string; to: string };
/** Chia khoảng ngày thành cột biểu đồ: theo ngày, theo tuần, hoặc theo tháng */
export function buckets({ from, to }: Range): Bucket[] {
  const days = diffDays(from, to) + 1;
  const out: Bucket[] = [];
  for (let start = from; start <= to; ) {
    const natural = days <= 31 ? start : days <= 92 ? addDays(mondayOf(start), 6) : monthBounds(monthOf(start)).to;
    const end = natural > to ? to : natural;
    const title = days <= 31 || start === end ? withYear(start) : `${dayMonth(start)} – ${withYear(end)}`;
    out.push({ label: days > 92 ? `T${Number(start.slice(5, 7))}` : dayMonth(start), title, from: start, to: end });
    start = addDays(end, 1);
  }
  return out;
}

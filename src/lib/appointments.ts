// Luật đặt giờ, không đụng tới database để dễ kiểm tra
import type { AppointmentStatus } from "@/generated/prisma/enums";

export const SLOT = 15; // đặt theo mốc 15 phút
export const LATE_AFTER = 15; // quá giờ hẹn từng này phút thì nhắc
export const MAX_AHEAD = 90; // đặt trước xa nhất, ngày

export const STATUS_LABEL: Record<AppointmentStatus, string> = { BOOKED: "Chưa tới", ARRIVED: "Đã tới", NO_SHOW: "Không tới", CANCELLED: "Đã hủy" };

/** "14:30" -> 870 */
export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const toTime = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export type Booking = { id: string; time: string; minutes: number; staffId: string | null };
export type Worker = { id: string; name: string; start: string; end: string };

export const overlaps = (a: Pick<Booking, "time" | "minutes">, b: Pick<Booking, "time" | "minutes">) =>
  toMinutes(a.time) < toMinutes(b.time) + b.minutes && toMinutes(b.time) < toMinutes(a.time) + a.minutes;

/** Các mốc giờ đặt được trong giờ mở cửa */
export function slots(open: string, close: string) {
  const out: string[] = [];
  for (let m = Math.ceil(toMinutes(open) / SLOT) * SLOT; m < toMinutes(close); m += SLOT) out.push(toTime(m));
  return out;
}

/** Điều cần cân nhắc trước khi đặt, vẫn cho lưu */
export function bookingWarnings(wish: Booking, workers: Worker[], others: Booking[]): string[] {
  const out: string[] = [];
  const clash = others.filter((o) => o.id !== wish.id && overlaps(o, wish));
  const chosen = workers.find((w) => w.id === wish.staffId);
  if (chosen) {
    if (wish.time < chosen.start || wish.time >= chosen.end) out.push(`${chosen.name} hôm đó làm từ ${chosen.start} đến ${chosen.end}.`);
    const own = clash.filter((o) => o.staffId === chosen.id);
    if (own.length) out.push(`${chosen.name} đã có khách hẹn lúc ${own.map((o) => `${o.time} (${o.minutes} phút)`).join(", ")}.`);
  }
  const onDuty = workers.filter((w) => w.start <= wish.time && wish.time < w.end);
  if (!onDuty.length) {
    if (!chosen) out.push("Giờ này chưa có thợ nào trong ca.");
  } else if (clash.length >= onDuty.length) out.push(`Giờ này đã có ${clash.length} khách hẹn mà chỉ có ${onDuty.length} thợ làm.`);
  return out;
}

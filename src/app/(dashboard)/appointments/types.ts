import type { AppointmentStatus } from "@/generated/prisma/enums";

export type AppointmentRow = {
  id: string;
  time: string;
  end: string;
  minutes: number;
  status: AppointmentStatus;
  name: string;
  /** Người đặt lịch được thì thấy đủ số để gọi, còn lại chỉ thấy 4 số cuối */
  phone: string | null;
  phoneTail: string | null;
  note: string | null;
  wanted: { id: string; name: string } | null;
  services: { id: string; name: string }[];
  /** Thợ nghỉ, trùng giờ */
  problems: string[];
  /** Số phút đã quá giờ hẹn, 0 = chưa tới giờ */
  overdue: number;
};

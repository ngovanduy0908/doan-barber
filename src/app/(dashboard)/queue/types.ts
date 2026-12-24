export type QueueStaff = { id: string; name: string };
export type QueueRow = {
  id: string;
  number: number;
  name: string | null;
  /** 4 số cuối, đủ để nhận ra khách mà không lộ số */
  phoneTail: string | null;
  note: string | null;
  wanted: QueueStaff | null;
  staff: QueueStaff | null;
  /** Giờ khách đã hẹn, nếu có đặt trước */
  bookedAt: string | null;
  /** Số phút đã chờ (chưa làm) hoặc đã làm (đang làm) */
  minutes: number;
  startTime: string | null;
  /** Người đang xem được bấm nút của khách này */
  mine: boolean;
};
/** Thợ có ca hôm nay và các số đang làm */
export type QueueWorker = QueueStaff & { level: number | null; positionLabel: string; serving: number[]; /** Khách hẹn thợ này sắp tới, vd "14:00" */ next: string | null };

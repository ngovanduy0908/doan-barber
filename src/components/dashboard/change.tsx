import { ArrowDown, ArrowUp } from "lucide-react";

// Tăng giảm so với kỳ trước
export function Change({ now, was }: { now: number; was: number }) {
  if (!was) return <>Kỳ trước chưa có phiếu</>;
  const percent = Math.round(((now - was) / was) * 100);
  if (!percent) return <>Bằng kỳ trước</>;
  const Icon = percent > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={percent > 0 ? "text-emerald-700" : "text-red-700"}>
      <Icon className="mb-0.5 inline size-3.5" aria-hidden /> {percent > 0 ? "Tăng" : "Giảm"} {Math.abs(percent).toLocaleString("vi-VN")}%
    </span>
  );
}

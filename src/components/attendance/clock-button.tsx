"use client";

import { useState, useTransition } from "react";
import { Loader2, LogIn, LogOut } from "lucide-react";
import { clock } from "@/app/(dashboard)/attendance/actions";
import { ConfirmDialog, type ConfirmCopy } from "@/components/dashboard/confirm-dialog";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { Button } from "@/components/ui/button";
import { vnTime } from "@/lib/dates";

const locate = () => new Promise<GeolocationPosition>((ok, fail) => navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }));

const whyFailed = (e: unknown) =>
  (e as GeolocationPositionError)?.code === 1
    ? "Bạn chưa cho phép lấy vị trí. Bấm vào biểu tượng ổ khóa cạnh địa chỉ web, bật Vị trí rồi thử lại."
    : "Không lấy được vị trí. Bật định vị trên điện thoại, ra gần cửa rồi thử lại, hoặc nhờ quản lý chấm bù.";

export function ClockButton({ kind, again, end }: { kind: "IN" | "OUT"; again: boolean; end: string }) {
  const [notice, setNotice] = useState<Notice>(null);
  const [ask, setAsk] = useState<ConfirmCopy | null>(null);
  const [pending, startTransition] = useTransition();

  const run = () => {
    setAsk(null);
    setNotice(null);
    if (!window.isSecureContext || !navigator.geolocation) return setNotice({ tone: "error", text: "Trình duyệt chỉ cho lấy vị trí khi web chạy địa chỉ https. Tạm thời nhờ quản lý chấm bù." });
    startTransition(async () => {
      let spot;
      try {
        const { coords } = await locate();
        spot = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
      } catch (e) {
        return setNotice({ tone: "error", text: whyFailed(e) });
      }
      const r = await clock(kind, spot);
      setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });
    });
  };
  const press = () => {
    if (kind === "OUT" && vnTime(new Date()) < end) return setAsk({ title: "Ra ca sớm?", desc: `Ca của bạn tới ${end} mới hết. Nếu lỡ ra ca, bạn bấm ra ca lại lúc về là được.`, cta: "Ra ca" });
    run();
  };

  return (
    <div className="space-y-3">
      <Button className="h-12 w-full text-base sm:w-60" variant={again ? "outline" : "default"} disabled={pending} onClick={press}>
        {pending ? <Loader2 className="size-5 animate-spin" /> : kind === "IN" ? <LogIn className="size-5" /> : <LogOut className="size-5" />}
        {pending ? "Đang lấy vị trí…" : kind === "IN" ? "Vào ca" : again ? "Ra ca lại" : "Ra ca"}
      </Button>
      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />
      <p className="text-sm text-muted-foreground">Web chỉ xem vị trí đúng lúc bạn bấm và chỉ lưu khoảng cách tới quán.</p>
      <ConfirmDialog copy={ask} pending={pending} onClose={() => setAsk(null)} onConfirm={run} />
    </div>
  );
}

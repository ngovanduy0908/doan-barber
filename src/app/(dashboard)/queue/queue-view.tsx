"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Play, Printer, Receipt, Ticket, Undo2, UserX } from "lucide-react";
import { ConfirmDialog, type ConfirmCopy } from "@/components/dashboard/confirm-dialog";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { SimpleSelect } from "@/components/ui/simple-select";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/validation";
import { moveTicket, startTicket } from "./actions";
import { printTicket } from "./print-ticket";
import { TakeSheet } from "./take-sheet";
import type { QueueRow, QueueWorker } from "./types";

type Props = {
  branches: { id: string; name: string }[];
  branchId: string;
  selfId: string;
  /** Điều phối được cho mọi thợ; thợ thì chỉ khách của mình */
  desk: boolean;
  canTake: boolean;
  canBill: boolean;
  waiting: QueueRow[];
  serving: QueueRow[];
  left: QueueRow[];
  doneCount: number;
  averageWait: number | null;
  workers: QueueWorker[];
  /** Khách hẹn hôm nay chưa tới */
  arrivals: React.ReactNode;
};

// 30 giây: đủ nhanh ở tiệm mà không tốn hết lượt chạy của gói miễn phí
const REFRESH_MS = 30_000;

export function QueueView({ branches, branchId, selfId, desk, canTake, canBill, waiting, serving, left, doneCount, averageWait, workers, arrivals }: Props) {
  const router = useRouter();
  const [taking, setTaking] = useState(false);
  const [starting, setStarting] = useState<QueueRow | null>(null);
  const [confirm, setConfirm] = useState<{ copy: ConfirmCopy; run: () => Promise<ActionResult> } | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();

  // Nhiều máy cùng dùng hàng chờ: tự tải lại khi trang đang được xem
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  const run = (action: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const r = await action();
      setStarting(null);
      setConfirm(null);
      setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });
    });

  const self = workers.find((w) => w.id === selfId);
  function start(t: QueueRow) {
    if (desk) return setStarting(t);
    const action = () => startTicket(t.id, selfId);
    if (!self?.serving.length) return run(action);
    setConfirm({
      copy: { title: `Bạn đang làm số ${self.serving.join(", ")} chưa xong`, desc: `Vẫn bắt đầu số ${t.number}? Chỉ nên làm khi khách trước đang chờ thuốc uốn, nhuộm.`, cta: `Bắt đầu số ${t.number}` },
      run: action,
    });
  }

  const branchQuery = branches.length > 1 ? `branch=${branchId}&` : "";

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hàng chờ</h1>
          <p className="text-sm text-muted-foreground">
            Hôm nay đã xong {doneCount} khách{averageWait !== null && `, chờ trung bình ${averageWait} phút`}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {branches.length > 1 ? (
            <SimpleSelect value={branchId} onValueChange={(v) => router.push(`/queue?branch=${v}`)} className="h-11 w-full sm:w-64" options={branches.map((b) => ({ value: b.id, label: b.name }))} />
          ) : (
            <p className="text-sm text-muted-foreground">{branches[0].name}</p>
          )}
          {canTake && (
            <Button className="h-11 w-full px-6 text-base sm:w-auto" onClick={() => setTaking(true)}>
              <Ticket className="size-5" /> Lấy số
            </Button>
          )}
        </div>
      </div>

      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      {arrivals}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Column title="Đang chờ" count={waiting.length} empty={canTake ? "Chưa có khách chờ. Khách vào thì bấm Lấy số." : "Chưa có khách chờ."}>
          {waiting.map((t) => (
            <Row
              key={t.id}
              ticket={t}
              detail={t.wanted ? `Chờ ${t.wanted.name}` : "Ai làm cũng được"}
              time={t.minutes < 1 ? "vừa tới" : `chờ ${t.minutes} phút`}
              late={t.minutes >= 30}
            >
              {t.mine && (desk || self) && (
                <Button className="h-10 flex-1 sm:flex-none" disabled={pending} onClick={() => start(t)}>
                  <Play className="size-4" /> Bắt đầu làm
                </Button>
              )}
              {t.mine && (
                <Button
                  variant="outline"
                  className="h-10"
                  disabled={pending}
                  onClick={() =>
                    setConfirm({
                      copy: { title: `Bỏ số ${t.number} khỏi hàng chờ?`, desc: "Dùng khi khách về hoặc gọi mãi không thấy. Khách quay lại thì vẫn đưa vào hàng chờ được.", cta: "Khách đã về", destructive: true },
                      run: () => moveTicket(t.id, "leave"),
                    })
                  }
                >
                  <UserX className="size-4" /> Khách về
                </Button>
              )}
              {canTake && (
                <Button variant="outline" size="icon" className="size-10" aria-label={`In số ${t.number}`} title="In số" onClick={() => printTicket(t.id)}>
                  <Printer className="size-4" />
                </Button>
              )}
            </Row>
          ))}
        </Column>

        <Column title="Đang làm" className="order-first lg:order-none" count={serving.length} empty="Chưa có khách đang làm.">
          {serving.map((t) => (
            <Row key={t.id} ticket={t} detail={`${t.staff?.name} làm từ ${t.startTime}`} time={t.minutes < 1 ? "vừa bắt đầu" : `${t.minutes} phút`}>
              {canBill && t.mine && (
                <Button className="h-10 flex-1 sm:flex-none" nativeButton={false} render={<Link href={`/pos?${branchQuery}ticket=${t.id}`} />}>
                  <Receipt className="size-4" /> Thanh toán
                </Button>
              )}
              {t.mine && (
                <Button
                  variant="outline"
                  className="h-10"
                  disabled={pending}
                  onClick={() =>
                    setConfirm({
                      copy: { title: `Trả số ${t.number} về hàng chờ?`, desc: "Dùng khi bấm nhầm hoặc muốn đổi thợ. Giờ bắt đầu sẽ được tính lại từ lần bấm sau.", cta: "Trả về hàng chờ" },
                      run: () => moveTicket(t.id, "back"),
                    })
                  }
                >
                  <Undo2 className="size-4" /> Trả lại
                </Button>
              )}
            </Row>
          ))}
        </Column>
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold">Thợ hôm nay</h2>
        {workers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Hôm nay chưa có thợ nào có ca ở chi nhánh này. Xem lại ở trang Ca làm.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {workers.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{w.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {w.positionLabel}
                    {w.next && `, có hẹn ${w.next}`}
                  </span>
                </span>
                <WorkerState worker={w} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {left.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Khách đã về, chưa làm</h2>
          <ul className="flex flex-wrap gap-2">
            {left.map((t) => (
              <li key={t.id} className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm">
                <span>
                  <b className="tabular-nums">Số {t.number}</b>
                  {t.name && ` · ${t.name}`}
                </span>
                {t.mine && (
                  <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => moveTicket(t.id, "restore"))}>
                    Khách quay lại
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Sheet open={taking} onOpenChange={setTaking}>
        <SheetContent className="w-full gap-0 p-0 sm:max-w-md">
          {taking && <TakeSheet branchId={branchId} branchName={branches.find((b) => b.id === branchId)!.name} workers={workers} onClose={() => setTaking(false)} />}
        </SheetContent>
      </Sheet>

      <Dialog open={!!starting} onOpenChange={(o) => !o && !pending && setStarting(null)}>
        <DialogContent className="sm:max-w-md">
          {starting && (
            <>
              <DialogHeader>
                <DialogTitle>Số {starting.number}: ai làm?</DialogTitle>
                <DialogDescription>Bấm tên thợ là web ghi giờ bắt đầu ngay.</DialogDescription>
              </DialogHeader>
              {workers.length === 0 && <p>Hôm nay chưa có thợ nào có ca ở chi nhánh này.</p>}
              <div className="grid max-h-[60svh] gap-2 overflow-y-auto">
                {sortWorkers(workers, starting.wanted?.id, selfId).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => startTicket(starting.id, w.id))}
                    className={cn(
                      "flex min-h-12 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left enabled:hover:border-primary disabled:opacity-60",
                      starting.wanted?.id === w.id && "border-primary bg-primary/15",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {w.name}
                        {w.id === selfId && " (bạn)"}
                      </span>
                      {starting.wanted?.id === w.id && <span className="block text-xs">Khách chọn thợ này</span>}
                      {w.next && <span className="block text-xs text-muted-foreground">Có khách hẹn lúc {w.next}</span>}
                    </span>
                    <WorkerState worker={w} />
                  </button>
                ))}
              </div>
              {pending && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Đang lưu…
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog copy={confirm?.copy ?? null} pending={pending} onClose={() => setConfirm(null)} onConfirm={() => confirm && run(confirm.run)} />
    </div>
  );
}

// Thợ khách chọn lên đầu, rồi tới người đang bấm, rồi người rảnh
function sortWorkers(workers: QueueWorker[], wantedId: string | undefined, selfId: string) {
  const rank = (w: QueueWorker) => (w.id === wantedId ? 0 : w.id === selfId ? 1 : w.serving.length ? 3 : 2);
  return [...workers].sort((a, b) => rank(a) - rank(b));
}

function WorkerState({ worker }: { worker: QueueWorker }) {
  return worker.serving.length ? (
    <Badge variant="secondary">Đang làm số {worker.serving.join(", ")}</Badge>
  ) : (
    <Badge className="bg-emerald-100 text-emerald-900">Rảnh</Badge>
  );
}

function Column({ title, count, empty, className, children }: { title: string; className?: string; count: number; empty: string; children: React.ReactNode }) {
  return (
    <section className={cn("space-y-3", className)}>
      <h2 className="font-semibold">
        {title} <span className="text-muted-foreground tabular-nums">({count})</span>
      </h2>
      {count === 0 ? <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{empty}</p> : <ul className="space-y-3">{children}</ul>}
    </section>
  );
}

function Row({ ticket: t, detail, time, late, children }: { ticket: QueueRow; detail: string; time: string; late?: boolean; children: React.ReactNode }) {
  return (
    <li>
      <Card className="gap-3 p-4">
        <div className="flex items-start gap-4">
          <span className="min-w-12 text-center text-4xl leading-none font-semibold tabular-nums">{t.number}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {t.name ?? "Khách"}
              {t.phoneTail && <span className="font-normal text-muted-foreground"> · …{t.phoneTail}</span>}
            </p>
            <p className="text-sm text-muted-foreground">
              {t.bookedAt && <b className="font-medium text-foreground">Hẹn {t.bookedAt}. </b>}
              {detail}
            </p>
            {t.note && <p className="text-sm break-words">{t.note}</p>}
          </div>
          <span className={cn("shrink-0 text-sm tabular-nums", late ? "font-medium text-red-700" : "text-muted-foreground")}>{time}</span>
        </div>
        <div className="flex flex-wrap gap-2 empty:hidden">{children}</div>
      </Card>
    </li>
  );
}

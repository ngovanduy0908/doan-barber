"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { setLate } from "@/app/(dashboard)/shifts/actions";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Position } from "@/generated/prisma/enums";
import { POSITION_LABEL } from "@/lib/labels";

type Person = { id: string; name: string; position: Position | null; start: string; late: boolean; inAt: string | null };

// Quản lý ghi người đi muộn ngay trên trang Tổng quan
export function Attendance({ date, people }: { date: string; people: Person[] }) {
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="border-b px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Người làm hôm nay</h2>
          <Link href="/attendance" className="text-sm font-medium underline underline-offset-4">
            Xem chấm công
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">Ai chấm công trễ thì web tự ghi. Người không chấm được, bạn bấm ghi tay. Đi muộn làm mất thưởng chuyên cần của tháng.</p>
      </div>
      {notice && (
        <div className="p-3">
          <NoticeBanner notice={notice} onClose={() => setNotice(null)} />
        </div>
      )}
      {people.length === 0 && <p className="px-4 py-3 text-muted-foreground">Hôm nay chưa có ai có ca ở đây.</p>}
      <ul className="divide-y">
        {people.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="min-w-0">
              <span className="block truncate font-medium">{p.name}</span>
              <span className="block text-sm text-muted-foreground">
                {p.position && `${POSITION_LABEL[p.position]}, `}ca {p.start}
                {p.inAt && `, đã vào ${p.inAt}`}
                {p.late && <b className="font-medium text-red-700"> · Đi muộn</b>}
              </span>
            </span>
            <Button
              variant="outline"
              className="h-10 shrink-0"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await setLate(p.id, date, !p.late);
                  setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });
                })
              }
            >
              {p.late ? "Bỏ đi muộn" : "Đi muộn"}
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

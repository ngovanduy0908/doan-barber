"use client";

import Link from "next/link";
import { UserCheck } from "lucide-react";
import { NoticeBanner } from "@/components/dashboard/notice-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LATE_AFTER } from "@/lib/appointments";
import { useMoves } from "./use-moves";
import type { AppointmentRow } from "./types";

// Khách hẹn hôm nay chưa tới, đặt ngay trên hàng chờ để người đứng quầy bấm một nút là có số
export function Arrivals({ rows, canAct, href }: { rows: AppointmentRow[]; canAct: boolean; href: string }) {
  const { notice, setNotice, pending, arrive } = useMoves();
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">
          Khách hẹn chưa tới <span className="text-muted-foreground tabular-nums">({rows.length})</span>
        </h2>
        <Link href={href} className="text-sm font-medium underline underline-offset-4">
          Xem lịch hẹn
        </Link>
      </div>
      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />
      <Card className="max-h-72 gap-0 overflow-y-auto p-0">
        <ul className="divide-y">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-14 shrink-0 text-lg font-semibold tabular-nums">{r.time}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.name}</span>
                <span className="block truncate text-sm text-muted-foreground">{r.wanted ? `Chờ ${r.wanted.name}` : "Ai làm cũng được"}</span>
                {r.problems[0] && <span className="block text-sm text-red-700">{r.problems[0]}</span>}
                {r.overdue >= LATE_AFTER && <span className="block text-sm text-red-700">Trễ {r.overdue} phút</span>}
              </span>
              {canAct && (
                <Button variant="outline" className="h-10 shrink-0" disabled={pending} onClick={() => arrive(r)}>
                  <UserCheck className="size-4" /> Khách tới
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

"use client";

import { useState, useTransition } from "react";
import type { ConfirmCopy } from "@/components/dashboard/confirm-dialog";
import type { Notice } from "@/components/dashboard/notice-banner";
import type { ActionResult } from "@/lib/validation";
import { printTicket, readAutoPrint } from "../queue/print-ticket";
import { arrive, moveAppointment, type AppointmentMove } from "./actions";
import type { AppointmentRow } from "./types";

type Ask = { copy: ConfirmCopy; run: () => Promise<ActionResult> } | null;

/** Các nút của một lịch hẹn, dùng ở trang Lịch hẹn và trang Hàng chờ */
export function useMoves() {
  const [notice, setNotice] = useState<Notice>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [pending, startTransition] = useTransition();
  const show = (r: ActionResult | { ok: true; message: string } | { ok: false; error: string }) => setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });

  const run = (action: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const r = await action();
      setAsk(null);
      show(r);
    });

  return {
    notice,
    setNotice,
    ask,
    setAsk,
    pending,
    run,
    arrive: (row: AppointmentRow) =>
      startTransition(async () => {
        const r = await arrive(row.id);
        show(r);
        if (r.ok && readAutoPrint()) printTicket(r.ticketId);
      }),
    move: (row: AppointmentRow, move: AppointmentMove) => {
      const action = () => moveAppointment(row.id, move);
      if (move === "restore") return run(action);
      setAsk({
        run: action,
        copy:
          move === "cancel"
            ? { title: `Hủy lịch của ${row.name}?`, desc: "Dùng khi khách báo không đến nữa. Bấm nhầm thì vẫn đặt lại được.", cta: "Hủy lịch", destructive: true }
            : { title: `${row.name} không tới?`, desc: "Web ghi nhớ theo số điện thoại, lần sau khách này đặt lịch sẽ có dòng nhắc.", cta: "Khách không tới", destructive: true },
      });
    },
  };
}

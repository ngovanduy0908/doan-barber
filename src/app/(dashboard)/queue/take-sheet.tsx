"use client";

import { useState, useTransition } from "react";
import { Printer, Ticket } from "lucide-react";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { SimpleSelect } from "@/components/ui/simple-select";
import { takeNumber } from "./actions";
import { printTicket, readAutoPrint, saveAutoPrint } from "./print-ticket";
import type { QueueWorker } from "./types";

const ANYONE = "anyone";
type Props = { branchId: string; branchName: string; workers: QueueWorker[]; onClose: () => void };

// Lấy số: không ô nào bắt buộc, bấm một cái là có số
export function TakeSheet({ branchId, branchName, workers, onClose }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [wanted, setWanted] = useState(ANYONE);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [taken, setTaken] = useState<{ id: string; number: number; ahead: number } | null>(null);
  const [autoPrint, setAutoPrint] = useState(readAutoPrint);
  const [pending, startTransition] = useTransition();

  function submit() {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await takeNumber({ branchId, name, phone, wantedStaffId: wanted === ANYONE ? null : wanted, note });
      if (r.ok) {
        setTaken(r);
        if (autoPrint) printTicket(r.id);
        return;
      }
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  }

  if (taken) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-6 p-6 text-center">
        <div role="status">
          <SheetTitle className="text-lg">Số của khách</SheetTitle>
          <p className="text-8xl font-semibold tabular-nums">{taken.number}</p>
          <SheetDescription className="mt-2 text-base">{taken.ahead ? `Còn ${taken.ahead} khách chờ trước` : "Không có ai chờ trước"}</SheetDescription>
        </div>
        <Button variant={autoPrint ? "outline" : "default"} className="h-11 px-8" onClick={() => printTicket(taken.id)}>
          <Printer className="size-4" /> {autoPrint ? "In lại" : "In số cho khách"}
        </Button>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="outline"
            className="h-11 px-5"
            onClick={() => {
              setTaken(null);
              setName("");
              setPhone("");
              setWanted(ANYONE);
              setNote("");
            }}
          >
            Lấy số khác
          </Button>
          <Button variant={autoPrint ? "default" : "outline"} className="h-11 px-8" onClick={onClose}>
            Xong
          </Button>
        </div>
      </div>
    );
  }

  return (
    <SheetForm icon={Ticket} title="Lấy số" subtitle={branchName} error={serverError} pending={pending} submitLabel={autoPrint ? "Lấy số và in" : "Lấy số"} onCancel={onClose} onSubmit={submit}>
      <p className="text-sm text-muted-foreground">Các ô dưới đều không bắt buộc. Khách vội thì bấm Lấy số luôn.</p>
      <FormField label="Khách muốn thợ nào" htmlFor="wanted" error={errors.wantedStaffId} hint={wanted === ANYONE ? undefined : "Chọn đích danh thợ bậc cao có thể cộng thêm tiền theo bảng giá."}>
        <SimpleSelect
          id="wanted"
          value={wanted}
          onValueChange={setWanted}
          className="h-10"
          options={[{ value: ANYONE, label: "Ai làm cũng được" }, ...workers.map((w) => ({ value: w.id, label: `${w.name}${w.serving.length ? ` (đang làm số ${w.serving.join(", ")})` : " (rảnh)"}` }))]}
        />
      </FormField>
      <FormField label="Tên khách" htmlFor="name" error={errors.name}>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} className="h-10" autoComplete="off" aria-invalid={!!errors.name} />
      </FormField>
      <FormField label="Điện thoại" htmlFor="phone" error={errors.phone} hint="Khách quen thì web tự điền tên.">
        <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-10" autoComplete="off" aria-invalid={!!errors.phone} />
      </FormField>
      <FormField label="Ghi chú" htmlFor="note" error={errors.note}>
        <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: cắt và gội" className="h-10" autoComplete="off" />
      </FormField>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={autoPrint}
          onChange={(e) => {
            setAutoPrint(e.target.checked);
            saveAutoPrint(e.target.checked);
          }}
          className="size-4 accent-primary"
        />
        In số ra giấy ngay (web nhớ riêng cho máy này)
      </label>
    </SheetForm>
  );
}

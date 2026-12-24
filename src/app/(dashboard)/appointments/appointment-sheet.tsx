"use client";

import { useEffect, useState, useTransition } from "react";
import { CalendarPlus } from "lucide-react";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { MAX_AHEAD, toMinutes, toTime } from "@/lib/appointments";
import { addDays, longDay, vnTime } from "@/lib/dates";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getBookingDay, saveAppointment, type BookingDay } from "./actions";
import type { AppointmentRow } from "./types";

export type ServiceOption = { id: string; name: string; durationMinutes: number };
const ANYONE = "anyone";
const DEFAULT_MINUTES = 30;

type Props = {
  row: AppointmentRow | null;
  branchId: string;
  branchName: string;
  initialDate: string;
  today: string;
  services: ServiceOption[];
  slots: string[];
  onClose: () => void;
  onDone: (message: string) => void;
};

export function AppointmentSheet({ row, branchId, branchName, initialDate, today, services, slots, onClose, onDone }: Props) {
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(row?.time ?? "");
  const [name, setName] = useState(row?.name ?? "");
  const [phone, setPhone] = useState(formatPhone(row?.phone));
  const [wanted, setWanted] = useState(row?.wanted?.id ?? ANYONE);
  const [chosen, setChosen] = useState<string[]>(row?.services.map((s) => s.id) ?? []);
  const [minutes, setMinutes] = useState<number | null>(row?.minutes ?? DEFAULT_MINUTES);
  const [note, setNote] = useState(row?.note ?? "");
  const [day, setDay] = useState<(BookingDay & { date: string }) | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  // Đổi ngày thì tải lại thợ có ca và giờ đã có khách
  useEffect(() => {
    let alive = true;
    getBookingDay(branchId, date).then(
      (d) => alive && d && setDay({ ...d, date }),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [branchId, date]);
  const ready = day?.date === date ? day : null;

  const nowTime = vnTime(new Date());
  const times = slots.filter((t) => date !== today || t > nowTime || t === row?.time);
  if (row && !times.includes(row.time)) times.unshift(row.time);

  const workers = ready?.workers ?? [];
  const missing = wanted !== ANYONE && !workers.some((w) => w.id === wanted);
  const wantedName = row?.wanted?.id === wanted ? row.wanted.name : "Thợ đã chọn";
  const busy = (ready?.bookings ?? []).filter((b) => b.id !== row?.id && (wanted === ANYONE || b.staffId === wanted));

  // Sửa ô nào thì lời nhắc cũ không còn đúng
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setWarnings([]);
  };
  function toggle(s: ServiceOption) {
    const next = chosen.includes(s.id) ? chosen.filter((x) => x !== s.id) : [...chosen, s.id];
    setChosen(next);
    setMinutes(services.filter((x) => next.includes(x.id)).reduce((n, x) => n + x.durationMinutes, 0) || DEFAULT_MINUTES);
    setWarnings([]);
  }

  function submit() {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await saveAppointment(row?.id ?? null, { branchId, date, time, minutes: minutes ?? 0, name, phone, wantedStaffId: wanted === ANYONE ? null : wanted, serviceIds: chosen, note, accepted: warnings });
      if (r.ok) return onDone(r.message);
      if ("warnings" in r) return setWarnings(r.warnings);
      setWarnings([]);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  }

  return (
    <SheetForm icon={CalendarPlus} title={row ? "Sửa lịch hẹn" : "Đặt lịch"} subtitle={branchName} error={serverError} warnings={warnings} pending={pending} submitLabel={warnings.length ? "Vẫn lưu" : "Lưu lịch"} onCancel={onClose} onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Tên khách" htmlFor="name" error={errors.name}>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} className="h-10" autoComplete="off" aria-invalid={!!errors.name} />
        </FormField>
        <FormField label="Điện thoại" htmlFor="phone" error={errors.phone} hint="Khách quen thì để trống tên cũng được.">
          <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => edit(setPhone)(e.target.value)} className="h-10" autoComplete="off" aria-invalid={!!errors.phone} />
        </FormField>
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium" id="services-label">
          Khách muốn làm gì
        </p>
        <div role="group" aria-labelledby="services-label" className="flex flex-wrap gap-2">
          {services.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={chosen.includes(s.id)}
              onClick={() => toggle(s)}
              className={cn("min-h-9 rounded-full border px-3 text-sm hover:border-primary", chosen.includes(s.id) && "border-primary bg-primary/15 font-medium")}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <FormField label="Ngày" htmlFor="date" error={errors.date} hint={date && longDay(date)}>
          <Input id="date" type="date" value={date} min={today} max={addDays(today, MAX_AHEAD)} onChange={(e) => e.target.value && edit(setDate)(e.target.value)} className="h-10" aria-invalid={!!errors.date} />
        </FormField>
        <FormField label="Làm khoảng" htmlFor="minutes" error={errors.minutes} hint="Tự cộng theo dịch vụ, sửa được.">
          <NumberInput id="minutes" value={minutes} onChange={edit(setMinutes)} max={600} suffix="phút" className="h-10 pr-12" aria-invalid={!!errors.minutes} />
        </FormField>
      </div>

      <FormField label="Thợ" htmlFor="wanted" error={errors.wantedStaffId ?? (missing && ready ? "Thợ này nghỉ hoặc làm nơi khác hôm đó" : undefined)} hint={ready && !workers.length ? "Ngày này chưa có thợ nào có ca ở đây." : "Thợ nghỉ hôm đó không có trong danh sách."}>
        <SimpleSelect
          id="wanted"
          value={wanted}
          onValueChange={edit(setWanted)}
          className="h-10"
          invalid={!!errors.wantedStaffId || (missing && !!ready)}
          options={[{ value: ANYONE, label: "Ai làm cũng được" }, ...(missing ? [{ value: wanted, label: wantedName }] : []), ...workers.map((w) => ({ value: w.id, label: w.name }))]}
        />
      </FormField>

      <FormField label="Giờ hẹn" htmlFor="time" error={errors.time}>
        <SimpleSelect id="time" value={time} onValueChange={edit(setTime)} className="h-10" placeholder={times.length ? "Chọn giờ" : "Hôm nay đã hết giờ"} invalid={!!errors.time} options={times.map((t) => ({ value: t, label: t }))} />
      </FormField>
      <div className="text-sm text-muted-foreground" aria-live="polite">
        {!ready ? "Đang xem lịch ngày này…" : busy.length ? `Đã có khách hẹn: ${busy.map((b) => `${b.time}–${toTime(toMinutes(b.time) + b.minutes)}`).join(", ")}` : wanted === ANYONE ? "Ngày này chưa có khách hẹn." : "Ngày này thợ chưa có khách hẹn."}
      </div>

      <FormField label="Ghi chú" htmlFor="note" error={errors.note}>
        <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} className="h-10" autoComplete="off" />
      </FormField>
    </SheetForm>
  );
}

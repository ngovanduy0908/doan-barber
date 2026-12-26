"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SearchSelect } from "@/components/ui/search-select";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Switch } from "@/components/ui/switch";
import { BANKS, type BankAccount } from "@/lib/vietqr";
import { TransferQr } from "../pos/qr-code";
import { saveSettings } from "./actions";

type Props = {
  setting: { bank: BankAccount | null; receiptWidth: number; receiptNote: string; afterHours: { from: string } };
  branches: { id: string; name: string; staffCanBill: boolean }[];
};

const BANK_OPTIONS = BANKS.map((b) => ({ value: b.bin, label: b.name }));

export function SettingsView({ setting, branches }: Props) {
  const [bin, setBin] = useState<number | null>(setting.bank ? Number(setting.bank.bin) : null);
  const [account, setAccount] = useState(setting.bank?.account ?? "");
  const [accountName, setAccountName] = useState(setting.bank?.name ?? "");
  const [width, setWidth] = useState(String(setting.receiptWidth));
  const [note, setNote] = useState(setting.receiptNote);
  const [billing, setBilling] = useState(() => new Set(branches.filter((b) => b.staffCanBill).map((b) => b.id)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    startTransition(async () => {
      const r = await saveSettings({
        bankBin: bin === null ? null : String(bin),
        bankAccount: account,
        bankAccountName: accountName,
        receiptWidth: width === "58" ? 58 : 80,
        receiptNote: note,
        billingBranchIds: [...billing],
      });
      setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });
      if (!r.ok) setErrors(r.fieldErrors ?? {});
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const cleanAccount = account.replace(/[\s.-]/g, "").toUpperCase();
  const preview = bin !== null && cleanAccount.length >= 4 && accountName.trim() ? { bin: String(bin), account: cleanAccount, name: accountName.trim().toUpperCase() } : null;

  return (
    <form onSubmit={submit} noValidate className="flex max-w-4xl flex-col gap-5 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Cài đặt</h1>
      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      <Card className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="space-y-4">
          <div>
            <h2 className="font-semibold">Tài khoản nhận chuyển khoản</h2>
            <p className="text-sm text-muted-foreground">Dùng để tạo mã QR đúng số tiền ở trang Thu ngân, chung cho cả chuỗi.</p>
          </div>
          <FormField label="Ngân hàng" htmlFor="bank" error={errors.bankBin}>
            <SearchSelect id="bank" value={bin} onValueChange={setBin} options={BANK_OPTIONS} placeholder="Gõ để tìm" invalid={!!errors.bankBin} />
          </FormField>
          <FormField label="Số tài khoản" htmlFor="account" error={errors.bankAccount}>
            <Input id="account" value={account} onChange={(e) => setAccount(e.target.value)} autoComplete="off" className="h-9 tabular-nums" aria-invalid={!!errors.bankAccount} />
          </FormField>
          <FormField label="Tên chủ tài khoản" htmlFor="accountName" error={errors.bankAccountName}>
            <Input id="accountName" value={accountName} onChange={(e) => setAccountName(e.target.value)} autoComplete="off" className="h-9 uppercase" aria-invalid={!!errors.bankAccountName} />
          </FormField>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Kiểm tra mã QR</p>
          {preview ? (
            <>
              <TransferQr bank={preview} amount={2000} content="DOANBARBER THU" />
              <p className="text-xs text-muted-foreground">Quét thử bằng app ngân hàng và xem đúng tên chủ tài khoản chưa rồi hãy lưu.</p>
            </>
          ) : (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Điền đủ 3 ô để xem mã</p>
          )}
        </div>
      </Card>

      <Card className="gap-3 p-5">
        <div>
          <h2 className="font-semibold">Thợ tự lên phiếu</h2>
          <p className="text-sm text-muted-foreground">Bật cho chi nhánh chưa có thu ngân: thợ tự lấy số và lên phiếu. Khi quản lý kiêm thu ngân thì tắt đi. Từ {setting.afterHours.from} thì chi nhánh nào thợ cũng tự lên phiếu được. Thợ chỉ lên được phiếu mình làm, không giảm giá, không hủy phiếu.</p>
        </div>
        <div className="divide-y rounded-lg border">
          {branches.map((b) => (
            <label key={b.id} className="flex cursor-pointer items-center justify-between gap-4 px-3 py-3 text-sm">
              {b.name}
              <Switch
                aria-label={`Thợ tự lên phiếu ở ${b.name}`}
                checked={billing.has(b.id)}
                onCheckedChange={(on) => {
                  const next = new Set(billing);
                  if (on) next.add(b.id);
                  else next.delete(b.id);
                  setBilling(next);
                }}
              />
            </label>
          ))}
        </div>
      </Card>

      <Card className="gap-4 p-5">
        <h2 className="font-semibold">Phiếu in</h2>
        <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <FormField label="Khổ giấy" htmlFor="width" hint="Xem trên hộp giấy in nhiệt.">
            <SimpleSelect id="width" value={width} onValueChange={setWidth} className="h-9" options={[{ value: "80", label: "80 mm" }, { value: "58", label: "58 mm" }]} />
          </FormField>
          <FormField label="Lời cảm ơn cuối phiếu" htmlFor="receiptNote" error={errors.receiptNote}>
            <Input id="receiptNote" value={note} onChange={(e) => setNote(e.target.value)} className="h-9" />
          </FormField>
        </div>
      </Card>

      <Button type="submit" disabled={pending} className="h-10 w-full sm:w-40">
        {pending && <Loader2 className="size-4 animate-spin" />}
        {pending ? "Đang lưu…" : "Lưu cài đặt"}
      </Button>
    </form>
  );
}

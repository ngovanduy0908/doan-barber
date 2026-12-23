import { encode } from "uqr";
import { BANKS, vietQrPayload, type BankAccount } from "@/lib/vietqr";
import { vnd } from "@/lib/format";

// Mã VietQR kèm thông tin để khách đối chiếu trước khi chuyển
export function TransferQr({ bank, amount, content }: { bank: BankAccount; amount: number; content: string }) {
  const { data, size } = encode(vietQrPayload(bank, amount, content), { ecc: "M", border: 2 });
  const path = data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border bg-white p-3 text-center text-sm text-stone-900">
      <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={`Mã QR chuyển khoản ${vnd.format(amount)}`} className="w-full max-w-56">
        <rect width={size} height={size} fill="#fff" />
        <path d={path} fill="#000" />
      </svg>
      <div>
        <p className="text-lg font-semibold tabular-nums">{vnd.format(amount)}</p>
        <p>
          {BANKS.find((b) => String(b.bin) === bank.bin)?.name} · <span className="tabular-nums">{bank.account}</span>
        </p>
        <p>{bank.name}</p>
        <p className="text-xs text-stone-600">{content}</p>
      </div>
    </div>
  );
}

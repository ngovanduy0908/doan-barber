"use client";

import { useState } from "react";
import { vnd } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Column = { label: string; title: string; value: number; /** Dòng phụ trong ô chú thích */ note?: string };
type Props = { name: string; columns: Column[]; unit: "money" | "customers"; height?: string };

/** 1500000 -> "1,5tr" */
const compact = (n: number) => (n >= 1e9 ? `${+(n / 1e9).toFixed(1)}tỷ` : n >= 1e6 ? `${+(n / 1e6).toFixed(1)}tr` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}k` : String(+n.toFixed(1))).replace(".", ",");

/** Mốc trên cùng của trục: số tròn, chia đôi vẫn tròn */
function niceTop(max: number, whole: boolean) {
  if (max <= 0) return whole ? 2 : 100_000;
  const unit = 10 ** Math.floor(Math.log10(max));
  const top = [1, 2, 4, 6, 8, 10].map((m) => m * unit).find((t) => t >= max)!;
  return whole ? Math.max(2, top) : top;
}

// Biểu đồ cột một màu. Chạm, rê chuột hoặc bấm Tab vào cột để xem số; bảng bên dưới có đủ mọi số
export function ColumnChart({ name, columns, unit, height = "h-52" }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const format = (n: number) => (unit === "money" ? vnd.format(n) : `${n.toLocaleString("vi-VN")} khách`);
  const top = niceTop(Math.max(...columns.map((c) => c.value)), unit === "customers");
  // Nhiều cột thì chỉ ghi nhãn cách quãng cho khỏi đè nhau
  const step = Math.ceil(columns.length / 8);
  const shown = active === null ? null : columns[active];

  return (
    <div>
      <div className={cn("relative flex", height)}>
        <div className="flex w-11 shrink-0 flex-col justify-between pr-2 text-right text-xs leading-none text-muted-foreground tabular-nums" aria-hidden>
          {[top, top / 2, 0].map((t) => (
            <span key={t} className="first:-translate-y-1/2 last:translate-y-1/2">
              {compact(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-px bg-border" />
            ))}
          </div>
          <ul className="absolute inset-0 flex" aria-label={name} onPointerLeave={() => setActive(null)}>
            {columns.map((c, i) => (
              <li key={c.title} className="h-full min-w-0 flex-1">
                <button
                  type="button"
                  aria-label={`${c.title}: ${format(c.value)}${c.note ? `, ${c.note}` : ""}`}
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="flex h-full w-full items-end justify-center px-px outline-none"
                >
                  <span className={cn("w-full max-w-6 rounded-t-sm bg-[#a87420]", active !== null && active !== i && "opacity-50")} style={{ height: `${(c.value / top) * 100}%`, minHeight: c.value ? 2 : 0 }} />
                </button>
              </li>
            ))}
          </ul>
          {shown && active !== null && (
            <div
              role="status"
              className="pointer-events-none absolute -top-2 z-10 rounded-lg border bg-popover px-3 py-2 text-sm whitespace-nowrap shadow-md"
              style={active < columns.length / 2 ? { left: `${((active + 1) / columns.length) * 100}%` } : { right: `${((columns.length - active) / columns.length) * 100}%` }}
            >
              <p className="font-semibold">{format(shown.value)}</p>
              <p className="text-xs text-muted-foreground">{[shown.title, shown.note].filter(Boolean).join(" · ")}</p>
            </div>
          )}
        </div>
      </div>
      <div className="mt-2 flex pl-11 text-xs text-muted-foreground tabular-nums" aria-hidden>
        {columns.map((c, i) => (
          <span key={c.title} className="flex min-w-0 flex-1 justify-center">
            {i % step === 0 && <span className={cn("whitespace-nowrap", columns.length > 12 && (i / step) % 2 === 1 && "max-sm:hidden")}>{c.label}</span>}
          </span>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">Xem dạng bảng</summary>
        <table className="mt-2 w-full">
          <tbody className="divide-y">
            {columns.map((c) => (
              <tr key={c.title}>
                <th scope="row" className="py-1.5 text-left font-normal">
                  {c.title}
                  {c.note && <span className="text-muted-foreground"> · {c.note}</span>}
                </th>
                <td className="py-1.5 text-right tabular-nums">{format(c.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

"use client";

import { useCallback, useEffect } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintBar({ auto, width, label = "In phiếu" }: { auto: boolean; width: number; label?: string }) {
  // Khổ trang in phải ghi rõ cả chiều cao, nên đo phiếu rồi đặt vừa khít: giấy cuộn không bị ngắt trang
  const setPaper = useCallback(() => {
    const receipt = document.querySelector("main");
    if (!receipt) return;
    const height = Math.ceil((receipt.getBoundingClientRect().height / 96) * 25.4) + 2;
    let style = document.getElementById("paper");
    if (!style) {
      style = document.createElement("style");
      style.id = "paper";
      document.head.append(style);
    }
    style.textContent = `@page { size: ${width}mm ${height}mm; margin: 0 }`;
  }, [width]);

  useEffect(() => {
    let alive = true;
    // Đợi phông chữ tải xong, không thì bản in bị sai chữ và đo sai chiều cao
    document.fonts.ready.then(() => {
      if (!alive) return;
      setPaper();
      if (auto) window.print();
    });
    return () => {
      alive = false;
    };
  }, [auto, setPaper]);

  return (
    <div className="mb-4 flex justify-center gap-2 print:hidden">
      <Button
        className="h-10 px-5"
        onClick={() => {
          setPaper();
          window.print();
        }}
      >
        <Printer className="size-4" /> {label}
      </Button>
      <Button variant="outline" className="h-10 px-5" onClick={() => window.close()}>
        Đóng
      </Button>
    </div>
  );
}

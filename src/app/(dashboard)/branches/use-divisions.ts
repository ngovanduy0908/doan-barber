"use client";

import { useEffect, useState } from "react";

export type Division = { code: number; name: string; wards: { code: number; name: string }[] };

// Danh sách hơi nặng (~137KB) nên chỉ tải khi mở form
export function useDivisions() {
  const [divisions, setDivisions] = useState<Division[] | null>(null);
  useEffect(() => {
    let alive = true;
    import("@/data/vn-divisions.json").then((m) => alive && setDivisions(m.default));
    return () => {
      alive = false;
    };
  }, []);
  return divisions;
}

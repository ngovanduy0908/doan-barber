"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markNewsSeen } from "./news-actions";

export function NewsSeen({ upTo }: { upTo: string }) {
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <span className="flex items-center gap-2">
      {failed && <span role="alert" className="text-sm text-red-700">Tải lại trang rồi thử lại</span>}
      <Button variant="outline" className="h-9" disabled={pending} onClick={() => startTransition(async () => setFailed(!(await markNewsSeen(upTo)).ok))}>
        <Check className="size-4" /> Đã xem
      </Button>
    </span>
  );
}

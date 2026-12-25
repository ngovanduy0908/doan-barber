"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markSeen } from "./actions";

export function MarkSeen({ upTo }: { upTo: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <>
      {error && <span role="alert" className="text-sm text-red-700">{error}</span>}
      <Button
        variant="outline"
        className="h-9"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await markSeen(upTo);
            setError(r.ok ? null : r.error);
          })
        }
      >
        <Check className="size-4" /> Đã xem hết
      </Button>
    </>
  );
}

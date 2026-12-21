"use client";

import { motion } from "motion/react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type Notice = { tone: "success" | "error"; text: string } | null;

export function NoticeBanner({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  if (!notice) return null;
  const Icon = notice.tone === "success" ? CheckCircle2 : AlertCircle;
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      role="status"
      className={cn(
        "flex shrink-0 items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
        notice.tone === "success" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900",
      )}
    >
      <span className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0" /> {notice.text}
      </span>
      <button onClick={onClose} aria-label="Đóng" className="text-muted-foreground hover:text-foreground">
        <X className="size-4" />
      </button>
    </motion.div>
  );
}

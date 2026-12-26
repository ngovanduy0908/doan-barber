import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { vnd } from "@/lib/format";
import type { ReviewItem } from "@/lib/review-types";
import { shortBranch } from "@/lib/schedule";
import { cn } from "@/lib/utils";

export function ReviewRow({ item: i, showNew }: { item: ReviewItem; showNew?: boolean }) {
  const gap = i.kind === "GAP" || i.kind === "RECOUNT";
  return (
    <Link href={i.href} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium">{i.title}</span>
          {i.flag && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-900">{i.flag}</span>}
          {showNew && i.fresh && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Mới</span>}
        </span>
        <span className="block text-sm break-words">
          {i.who}
          {i.reason && `: ${i.reason}`}
        </span>
        <span className="block text-sm text-muted-foreground">{i.detail}</span>
        <span className="block text-sm text-muted-foreground tabular-nums">
          {shortBranch(i.branch)}, {i.when}
        </span>
      </span>
      <span className={cn("shrink-0 font-semibold tabular-nums", gap && i.amount < 0 && "text-red-700")}>{gap && i.amount > 0 ? "+" : ""}{vnd.format(i.amount)}</span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

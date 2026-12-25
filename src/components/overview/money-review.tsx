import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { MarkSeen } from "@/app/(dashboard)/review/mark-seen";
import { Card } from "@/components/ui/card";
import type { CurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getReview } from "@/lib/review";
import { ReviewRow } from "./review-item";

const MAX = 5;
const DAYS = 30; // chưa bấm Đã xem lần nào thì chỉ nhắc việc trong 30 ngày

export async function MoneyReview({ user }: { user: CurrentUser }) {
  const now = new Date();
  const { reviewedAt } = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { reviewedAt: true } });
  const since = new Date(now.getTime() - DAYS * 86_400_000);
  const { items } = await getReview(user.id, reviewedAt, { gt: reviewedAt && reviewedAt > since ? reviewedAt : since });
  const fresh = items.filter((i) => i.fresh);
  // Việc đáng ngờ nhất lên trước, để không bị khuất
  const shown = [...fresh.filter((i) => i.flag), ...fresh.filter((i) => !i.flag)].slice(0, MAX);

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="font-semibold">
          Cần xem lại về tiền {fresh.length > 0 && <span className="text-muted-foreground tabular-nums">({fresh.length})</span>}
        </h2>
        <span className="flex items-center gap-3">
          <Link href="/review" className="text-sm font-medium underline underline-offset-4">
            Xem tất cả
          </Link>
          {fresh.length > 0 && <MarkSeen upTo={now.toISOString()} />}
        </span>
      </div>
      {fresh.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-3 text-muted-foreground">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-700" /> Không có phiếu hủy, giảm giá nhiều, lệch tiền hay khoản chi nào mới.
        </p>
      ) : (
        <ul className="divide-y">
          {shown.map((i) => (
            <li key={i.id}>
              <ReviewRow item={i} />
            </li>
          ))}
        </ul>
      )}
      {fresh.length > MAX && <p className="border-t px-4 py-2 text-sm text-muted-foreground">Còn {fresh.length - MAX} việc nữa, bấm Xem tất cả.</p>}
    </Card>
  );
}

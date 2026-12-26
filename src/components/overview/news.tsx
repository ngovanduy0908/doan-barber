import Link from "next/link";
import { CheckCircle2, ChevronRight, Info, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { CurrentUser } from "@/lib/auth";
import { getNews } from "@/lib/news";
import { cn } from "@/lib/utils";
import { NewsSeen } from "./news-seen";

const ICON = { good: [CheckCircle2, "text-emerald-700"], bad: [XCircle, "text-red-700"], info: [Info, "text-sky-700"] } as const;
const MAX = 8;

/** Không có tin thì không hiện gì */
export async function News({ user }: { user: CurrentUser }) {
  const now = new Date().toISOString();
  const items = await getNews(user);
  if (!items.length) return null;
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="font-semibold">
          Tin mới <span className="text-muted-foreground tabular-nums">({items.length})</span>
        </h2>
        <NewsSeen upTo={now} />
      </div>
      <ul className="divide-y">
        {items.slice(0, MAX).map((i) => {
          const [Icon, color] = ICON[i.tone];
          return (
            <li key={i.key}>
              <Link href={i.href} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/50">
                <Icon className={cn("mt-0.5 size-5 shrink-0", color)} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium break-words">{i.title}</span>
                  {i.detail && <span className="block text-sm break-words">{i.detail}</span>}
                  <span className="block text-sm text-muted-foreground tabular-nums">{i.when}</span>
                </span>
                <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          );
        })}
      </ul>
      {items.length > MAX && <p className="border-t px-4 py-2 text-sm text-muted-foreground">Còn {items.length - MAX} tin nữa, xem ở trang Xin nghỉ và Lịch & thu nhập.</p>}
    </Card>
  );
}

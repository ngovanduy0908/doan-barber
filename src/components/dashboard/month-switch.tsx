import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { monthLabel, shiftMonth } from "@/lib/payroll";

/** Nút lùi, tới một tháng. Không cho xem tháng chưa tới */
export function MonthSwitch({ month, isCurrent, path }: { month: string; isCurrent: boolean; path: string }) {
  const arrow = (n: 1 | -1, label: string, Icon: typeof ChevronLeft) =>
    n === 1 && isCurrent ? (
      <Button variant="outline" size="icon" className="size-9" aria-label={label} disabled>
        <Icon className="size-4" />
      </Button>
    ) : (
      <Button variant="outline" size="icon" className="size-9" aria-label={label} nativeButton={false} render={<Link href={`${path}?month=${shiftMonth(month, n)}`} />}>
        <Icon className="size-4" />
      </Button>
    );
  return (
    <div className="flex w-full items-center gap-1 sm:w-auto">
      {arrow(-1, "Tháng trước", ChevronLeft)}
      <p className="min-w-32 flex-1 text-center font-medium tabular-nums">{monthLabel(month)}</p>
      {arrow(1, "Tháng sau", ChevronRight)}
    </div>
  );
}

import "server-only";
// Mọi con số của báo cáo. Chỉ tính phiếu đã thu tiền (PAID); tip là tiền của thợ nên không nằm trong doanh thu
import { Prisma } from "@/generated/prisma/client";
import type { PaymentMethod, Position } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { dateRange, fromDb, vnDate, vnDateTime, vnTime, weekday } from "@/lib/dates";
import { buckets, previousRange, type Range } from "@/lib/report-range";

type Scope = { range: Range; branchId: string | null };
const sql = Prisma.sql;

const inScope = ({ range, branchId }: Scope) =>
  sql`b."businessDate" BETWEEN ${range.from}::date AND ${range.to}::date ${branchId ? sql`AND b."branchId" = ${branchId}` : Prisma.empty}`;
const paid = (s: Scope) => sql`b."status" = 'PAID' AND ${inScope(s)}`;
const hasService = sql`EXISTS (SELECT 1 FROM "BillLine" x WHERE x."billId" = b."id" AND x."serviceId" IS NOT NULL)`;
// Giờ trong database là UTC
const vnHour = (column: Prisma.Sql) => sql`EXTRACT(HOUR FROM ${column} + INTERVAL '7 hours')::int`;

export async function totalsOf(scope: Scope, before?: Date) {
  const [row] = await prisma.$queryRaw<{ bills: number; revenue: number; cash: number; tip: number; discount: number; discounted: number }[]>`
    SELECT COUNT(*)::int AS "bills",
           COALESCE(SUM(b."total"), 0)::float8 AS "revenue",
           COALESCE(SUM(b."total") FILTER (WHERE b."paymentMethod" = ${"CASH" satisfies PaymentMethod}::"PaymentMethod"), 0)::float8 AS "cash",
           COALESCE(SUM(b."tip"), 0)::float8 AS "tip",
           COALESCE(SUM(b."discount"), 0)::float8 AS "discount",
           (COUNT(*) FILTER (WHERE b."discount" > 0))::int AS "discounted"
    FROM "Bill" b WHERE ${paid(scope)} ${before ? sql`AND b."createdAt" <= ${before.toISOString()}::timestamp` : Prisma.empty}`;
  return row;
}

export type StaffRow = { id: string; name: string; position: Position | null; customers: number; asked: number; services: number; products: number; commission: number; tip: number };
export type ItemRow = { id: string; name: string; quantity: number; revenue: number; costPrice: number | null };

export async function getReport(scope: Scope) {
  const { range, branchId } = scope;
  const today = vnDate();
  const previous = previousRange(range);
  // Hôm nay chưa hết ngày: kỳ trước cũng chỉ tính tới đúng giờ này
  const cutoff = range.to === today ? vnDateTime(previous.to, vnTime(new Date())) : undefined;
  const oneDay = range.from === range.to;

  const [totals, before, days, hourly, byBranch, staff, tips, services, products, starts, waits, left, cancelled, unticketed, closes] = await Promise.all([
    totalsOf(scope),
    totalsOf({ range: previous, branchId }, cutoff),
    prisma.$queryRaw<{ day: Date; revenue: number; bills: number }[]>`
      SELECT b."businessDate" AS "day", SUM(b."total")::float8 AS "revenue", COUNT(*)::int AS "bills" FROM "Bill" b WHERE ${paid(scope)} GROUP BY 1`,
    oneDay
      ? prisma.$queryRaw<{ hour: number; revenue: number; bills: number }[]>`
          SELECT ${vnHour(sql`b."createdAt"`)} AS "hour", SUM(b."total")::float8 AS "revenue", COUNT(*)::int AS "bills" FROM "Bill" b WHERE ${paid(scope)} GROUP BY 1`
      : [],
    prisma.$queryRaw<{ id: string; name: string; revenue: number; bills: number }[]>`
      SELECT br."id", br."name", SUM(b."total")::float8 AS "revenue", COUNT(*)::int AS "bills"
      FROM "Bill" b JOIN "Branch" br ON br."id" = b."branchId" WHERE ${paid(scope)} GROUP BY br."id", br."name" ORDER BY 3 DESC`,
    // Dòng có hai người thì thợ phụ là người giúp: doanh thu tính cho người làm chính, hoa hồng ai nhận phần nấy
    prisma.$queryRaw<Omit<StaffRow, "tip">[]>`
      SELECT u."id", u."fullName" AS "name", u."position",
             (COUNT(DISTINCT b."id") FILTER (WHERE l."serviceId" IS NOT NULL))::int AS "customers",
             (COUNT(DISTINCT b."id") FILTER (WHERE l."customerAsked" AND w."main"))::int AS "asked",
             COALESCE(SUM(l."amount") FILTER (WHERE l."serviceId" IS NOT NULL AND w."main"), 0)::float8 AS "services",
             COALESCE(SUM(l."amount") FILTER (WHERE l."productId" IS NOT NULL), 0)::float8 AS "products",
             SUM(w."amount")::float8 AS "commission"
      FROM (SELECT s.*, (s."position" IS DISTINCT FROM 'ASSISTANT_BARBER' OR NOT EXISTS (SELECT 1 FROM "BillStaff" o WHERE o."lineId" = s."lineId" AND o."id" <> s."id")) AS "main" FROM "BillStaff" s) w
      JOIN "BillLine" l ON l."id" = w."lineId" JOIN "Bill" b ON b."id" = l."billId" JOIN "User" u ON u."id" = w."userId"
      WHERE ${paid(scope)} GROUP BY u."id" ORDER BY "services" DESC, "commission" DESC`,
    prisma.$queryRaw<{ id: string; tip: number }[]>`
      SELECT b."tipUserId" AS "id", SUM(b."tip")::float8 AS "tip" FROM "Bill" b WHERE ${paid(scope)} AND b."tip" > 0 GROUP BY 1`,
    prisma.$queryRaw<ItemRow[]>`
      SELECT i."id", i."name", SUM(l."quantity")::int AS "quantity", SUM(l."amount")::float8 AS "revenue", NULL::int AS "costPrice"
      FROM "BillLine" l JOIN "Bill" b ON b."id" = l."billId" JOIN "Service" i ON i."id" = l."serviceId" WHERE ${paid(scope)} GROUP BY i."id" ORDER BY "revenue" DESC`,
    prisma.$queryRaw<ItemRow[]>`
      SELECT i."id", i."name", SUM(l."quantity")::int AS "quantity", SUM(l."amount")::float8 AS "revenue", i."costPrice"
      FROM "BillLine" l JOIN "Bill" b ON b."id" = l."billId" JOIN "Product" i ON i."id" = l."productId" WHERE ${paid(scope)} GROUP BY i."id" ORDER BY "revenue" DESC`,
    prisma.$queryRaw<{ day: Date; hour: number; customers: number }[]>`
      SELECT b."businessDate" AS "day", ${vnHour(sql`b."startedAt"`)} AS "hour", COUNT(*)::int AS "customers" FROM "Bill" b WHERE ${paid(scope)} AND ${hasService} GROUP BY 1, 2`,
    prisma.$queryRaw<{ tickets: number; minutes: number | null; late: number }[]>`
      SELECT COUNT(*)::int AS "tickets", AVG(EXTRACT(EPOCH FROM b."startedAt" - b."createdAt") / 60)::float8 AS "minutes",
             (COUNT(*) FILTER (WHERE b."startedAt" - b."createdAt" >= INTERVAL '30 minutes'))::int AS "late"
      FROM "QueueTicket" b WHERE b."startedAt" IS NOT NULL AND ${inScope(scope)}`,
    prisma.$queryRaw<{ count: number }[]>`SELECT COUNT(*)::int AS "count" FROM "QueueTicket" b WHERE b."status" = 'LEFT' AND ${inScope(scope)}`,
    prisma.$queryRaw<{ count: number; amount: number }[]>`
      SELECT COUNT(*)::int AS "count", COALESCE(SUM(b."total"), 0)::float8 AS "amount" FROM "Bill" b WHERE b."status" = 'CANCELLED' AND ${inScope(scope)}`,
    prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS "count" FROM "Bill" b WHERE ${paid(scope)} AND ${hasService} AND NOT EXISTS (SELECT 1 FROM "QueueTicket" t WHERE t."billId" = b."id")`,
    prisma.cashClose.findMany({
      where: { ...(branchId && { branchId }), closedAt: { gte: vnDateTime(range.from, "00:00"), lt: new Date(vnDateTime(range.to, "00:00").getTime() + 86_400_000) } },
      select: { countedCash: true, expectedCash: true },
    }),
  ]);

  // Biểu đồ doanh thu: một ngày thì theo giờ thu tiền, nhiều ngày thì theo ngày / tuần / tháng
  const byDay = new Map(days.map((d) => [fromDb(d.day), d]));
  const hourSpan = (hours: number[]) => {
    const from = Math.min(8, ...hours);
    return Array.from({ length: Math.max(20, ...hours) - from + 1 }, (_, i) => from + i);
  };
  const trend = oneDay
    ? hourSpan(hourly.map((h) => h.hour)).map((hour) => {
        const row = hourly.find((h) => h.hour === hour);
        return { label: `${hour}h`, title: `${hour}h – ${hour + 1}h`, value: row?.revenue ?? 0, bills: row?.bills ?? 0 };
      })
    : buckets(range).map((b) => {
        const rows = dateRange(b.from, b.to).flatMap((d) => byDay.get(d) ?? []);
        return { label: b.label, title: b.title, value: rows.reduce((n, r) => n + r.revenue, 0), bills: rows.reduce((n, r) => n + r.bills, 0) };
      });

  const hours = hourSpan(starts.map((s) => s.hour)).map((hour) => ({
    label: `${hour}h`,
    title: `${hour}h – ${hour + 1}h`,
    value: starts.reduce((n, s) => n + (s.hour === hour ? s.customers : 0), 0),
  }));

  // Trung bình mỗi thứ trong tuần. Ngày không có khách nào coi như tiệm nghỉ hoặc chưa dùng web, không tính
  const open = new Map<string, number>();
  for (const s of starts) open.set(fromDb(s.day), (open.get(fromDb(s.day)) ?? 0) + s.customers);
  const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((label, i) => {
    const counts = [...open].filter(([d]) => weekday(d) === i).map(([, n]) => n);
    return { label, title: i === 6 ? "Chủ nhật" : `Thứ ${i + 2}`, value: counts.length ? Math.round((counts.reduce((a, b) => a + b, 0) / counts.length) * 10) / 10 : 0, days: counts.length };
  });

  const tipOf = new Map(tips.map((t) => [t.id, t.tip]));
  const gaps = closes.map((c) => c.countedCash - c.expectedCash);
  return {
    previous,
    sameHour: !!cutoff,
    totals,
    before,
    trend,
    hours,
    weekdays: open.size >= 14 ? weekdays : null,
    byBranch,
    staff: staff.map<StaffRow>((s) => ({ ...s, tip: tipOf.get(s.id) ?? 0 })),
    services,
    products,
    wait: { ...waits[0], left: left[0].count },
    cancelled: cancelled[0],
    unticketed: unticketed[0].count,
    closes: { count: closes.length, short: gaps.reduce((n, g) => n + Math.min(g, 0), 0), over: gaps.reduce((n, g) => n + Math.max(g, 0), 0), wrong: gaps.filter((g) => g !== 0).length },
  };
}
export type Report = Awaited<ReturnType<typeof getReport>>;

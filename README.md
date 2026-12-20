# Đoàn Barber – Hệ thống quản lý chuỗi cắt tóc

> *Mỗi đường kéo là một tuyên ngôn.*

Web quản lý cho chuỗi barbershop Đoàn Barber: nhân sự, chi nhánh, ca làm & điều động thợ, dịch vụ, hoa hồng, khách hàng. Web dành cho chủ / quản lý; app nhân viên (chấm công, báo ca) sẽ làm sau.

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Web + backend | Next.js 16 (App Router), TypeScript |
| Giao diện | Tailwind CSS 4, shadcn/ui, Motion (animation) |
| Database | PostgreSQL, Prisma 7 |
| Đăng nhập | Email hoặc số điện thoại + mật khẩu (scrypt), phiên JWT trong cookie httpOnly |

## Chạy trên máy

Yêu cầu: Node.js 20+.

```bash
npm install                 # cài thư viện (tự sinh Prisma Client)
cp .env.example .env        # rồi điền SESSION_SECRET, ADMIN_*
npx prisma dev --name doan-barber --detach   # lần đầu: tạo database cục bộ
npm run db:migrate          # tạo bảng
npm run db:seed             # tạo tài khoản admin + dữ liệu mẫu
npm run dev                 # mở http://localhost:3000
```

Những lần sau chỉ cần `npm run db:start` rồi `npm run dev`.

## Lệnh hay dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy web |
| `npm run db:start` / `db:stop` | Bật / tắt database cục bộ |
| `npm run db:migrate` | Áp thay đổi trong `prisma/schema.prisma` |
| `npm run db:seed` | Tạo / cập nhật admin từ `.env` + dữ liệu mẫu |
| `npm run db:studio` | Xem / sửa dữ liệu dạng bảng |
| `npm run lint` | Kiểm tra code |

## Cấu trúc chính

```
prisma/
  schema.prisma     cấu trúc database (có chú thích tiếng Việt)
  migrations/       lịch sử thay đổi database (+ luật CHECK)
  seed.ts           admin cố định + dữ liệu mẫu
src/
  app/login/        trang đăng nhập
  app/logout/       xóa phiên
  lib/auth.ts       phiên đăng nhập, lấy người dùng hiện tại
  lib/brand.ts      tên thương hiệu, slogan
  lib/labels.ts     tên tiếng Việt của quyền, chức danh
  proxy.ts          chặn trang khi chưa đăng nhập
```

## Phân quyền

- **Quyền** (làm gì trên web): Admin · Quản lý · Thu ngân · Nhân viên
- **Chức danh** (làm gì trong tiệm): Thợ chính · Thợ phụ · Thợ gội · Lễ tân
- Admin hệ thống: đúng 1 tài khoản, lấy từ `.env`, không thuộc chi nhánh nào.
- Mọi người khác bắt buộc có chi nhánh gốc; có thể được điều động sang chi nhánh khác theo ca.

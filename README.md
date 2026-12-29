# Đoàn Barber: hệ thống quản lý chuỗi cắt tóc

> *Mỗi đường kéo là một tuyên ngôn.*

Web quản lý cho chuỗi barbershop Đoàn Barber: lấy số, tính tiền, chấm công, xếp lịch, tính lương và báo cáo cho nhiều chi nhánh. Thợ dùng trên điện thoại, quầy dùng trên máy tính.

![Trang Tổng quan của Admin](docs/images/tong-quan.jpg)

## Video hướng dẫn

Mỗi vai một video, có giọng đọc và phụ đề. Bấm vào ảnh để tải video về xem.

| | |
|---|---|
| [![Video cho thợ](docs/images/video-tho.jpg)](https://github.com/ngovanduy0908/doan-barber/releases/download/huong-dan-v1/1-tho.mp4) | [![Video cho thu ngân](docs/images/video-thu-ngan.jpg)](https://github.com/ngovanduy0908/doan-barber/releases/download/huong-dan-v1/2-thu-ngan.mp4) |
| [![Video cho quản lý](docs/images/video-quan-ly.jpg)](https://github.com/ngovanduy0908/doan-barber/releases/download/huong-dan-v1/3-quan-ly.mp4) | [![Video cho Admin](docs/images/video-admin.jpg)](https://github.com/ngovanduy0908/doan-barber/releases/download/huong-dan-v1/4-admin.mp4) |

- **[Cách dùng web theo từng vai](docs/huong-dan-su-dung.md)**: tóm tắt từng việc, kèm số phút trong video.
- **[Tất cả video và tài liệu PDF](https://github.com/ngovanduy0908/doan-barber/releases/tag/huong-dan-v1)**

## Tính năng

| Nhóm | Có gì |
|---|---|
| Đón khách | Lấy số và in số, hàng chờ, lịch hẹn, hồ sơ khách quen |
| Thu ngân | Lên phiếu, mã QR chuyển khoản đúng số tiền, tip, in phiếu, báo phiếu sai, chốt ca |
| Nhân sự | Nhân viên và phân quyền, lịch làm, điều động giữa chi nhánh, chấm công theo vị trí, xin nghỉ |
| Lương | Hoa hồng theo dịch vụ và chức danh, ngoài giờ, thưởng chuyên cần, ứng và phạt, chốt lương, phiếu lương |
| Cửa hàng | Bảng giá chung và giá riêng từng chi nhánh, sản phẩm, nhập hàng, kiểm kho |
| Quản trị | Báo cáo doanh thu, so sánh chi nhánh, danh sách việc về tiền cần xem lại |

<details>
<summary><b>Xem thêm ảnh</b></summary>

**Thu ngân: tính tiền bằng mã QR**
![Trang Thu ngân](docs/images/thu-ngan.jpg)

**Thợ dùng trên điện thoại**
![Chấm công, hàng chờ và hoa hồng trên điện thoại](docs/images/dien-thoai.jpg)

**Lịch làm và điều động**
![Trang Ca làm và điều động](docs/images/lich-lam.jpg)

**Bảng lương**
![Trang Bảng lương](docs/images/bang-luong.jpg)

**Báo cáo**
![Trang Báo cáo](docs/images/bao-cao.jpg)

</details>

Ảnh và video dùng dữ liệu mẫu, không phải số liệu thật của tiệm.

## Phân quyền

| Quyền | Làm được gì |
|---|---|
| **Admin** | Mọi việc, ở mọi chi nhánh. Chỉ có 1 tài khoản Admin hệ thống, lấy từ file `.env` |
| **Quản lý** | Việc của thu ngân, thêm giảm giá, hủy phiếu, xếp lịch, duyệt đơn, xem báo cáo của chi nhánh mình |
| **Thu ngân** | Lấy số, lịch hẹn, lên phiếu, chốt ca, khách hàng |
| **Nhân viên** | Chấm công, nhận khách, xem lịch và thu nhập của mình, xin nghỉ, tự lên phiếu khi được phép |

Quyền tách riêng với chức danh (thợ chính, thợ phụ, thợ gội, lễ tân). Ví dụ một người vừa là quản lý vừa là thợ chính thì vẫn có hoa hồng cắt tóc.

## Cài đặt trên máy

Cần có [Node.js](https://nodejs.org) 22.12 trở lên và Git.

**1. Tải code và cài thư viện**

```bash
git clone https://github.com/ngovanduy0908/doan-barber.git
cd doan-barber
npm install
```

**2. Tạo file `.env`**

```bash
cp .env.example .env
```

Mở `.env` và điền `SESSION_SECRET`, `ADMIN_PASSWORD`, cùng `ADMIN_PHONE` hoặc `ADMIN_EMAIL`. Trong file có ghi cách tạo `SESSION_SECRET`.

**3. Tạo database**

```bash
npx prisma dev --name doan-barber --detach
npx prisma migrate deploy
npm run db:seed
```

Lệnh đầu in ra địa chỉ database. Nếu cổng khác `51217` thì sửa lại `DATABASE_URL` trong `.env` trước khi chạy hai lệnh sau.

**4. Chạy web**

```bash
npm run dev
```

Mở <http://localhost:3000> và đăng nhập bằng tài khoản Admin trong `.env`.

Những lần sau chỉ cần `npm run db:start` rồi `npm run dev`.

## Lệnh hay dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy web khi đang phát triển |
| `npm run build` rồi `npm run start` | Đóng gói và chạy bản chính thức |
| `npm run db:start` / `npm run db:stop` | Bật / tắt database trên máy |
| `npx prisma migrate deploy` | Cập nhật bảng sau khi tải code mới về |
| `npm run db:seed` | Tạo hoặc đặt lại tài khoản Admin theo `.env`; database trống thì thêm dữ liệu mẫu |
| `npm run db:studio` | Xem dữ liệu dạng bảng |
| `npm run lint` | Kiểm tra code |

## Đưa lên mạng

Web chạy trên [Netlify](https://www.netlify.com) (nhánh `live`), database ở [Neon](https://neon.com). Cả hai dùng gói miễn phí.

- Đẩy code lên `main` thì web trên mạng **chưa** đổi. Khi muốn cập nhật web thật:

  ```bash
  git push origin main:live
  ```

- Mỗi lần cập nhật tốn 15 trong 300 điểm miễn phí mỗi tháng của Netlify, nên gom vài thay đổi rồi hãy đưa lên.
- Nếu có thay đổi cấu trúc database: chạy `npx prisma migrate deploy` với `DATABASE_URL` của Neon (loại kết nối thẳng, không phải `-pooler`) **trước** khi đẩy lên `live`.
- Biến môi trường (`DATABASE_URL` loại `-pooler`, `SESSION_SECRET`, `APP_URL`, `MAIL_*`, `GMAIL_*`) đặt trong phần cài đặt của Netlify, không nằm trong code.

## Công nghệ

| Phần | Dùng |
|---|---|
| Web và backend | Next.js 16 (App Router), React 19, TypeScript |
| Giao diện | Tailwind CSS 4, shadcn/ui, Motion |
| Database | PostgreSQL, Prisma 7 |
| Bản đồ | Leaflet, OpenStreetMap |
| Đăng nhập | Số điện thoại hoặc email, mật khẩu băm bằng scrypt, phiên JWT trong cookie httpOnly |
| Email | Gmail hoặc Resend |

## Cấu trúc code

```
docs/                 cách dùng web và ảnh
prisma/
  schema.prisma       cấu trúc database, có chú thích tiếng Việt
  migrations/         lịch sử thay đổi database
  seed.ts             tài khoản Admin và dữ liệu mẫu
src/
  app/(dashboard)/    các trang sau khi đăng nhập, mỗi trang một thư mục
  app/login/          trang đăng nhập
  app/ticket, receipt, payslip/   bản in số, phiếu tính tiền, phiếu lương
  components/         thành phần giao diện dùng chung
  lib/                quy tắc nghiệp vụ: lương, lịch làm, phân quyền, báo cáo...
  proxy.ts            chặn trang khi chưa đăng nhập
```

## Bảo mật

Kho code này công khai. File `.env` chứa mật khẩu và khóa bí mật, đã được loại khỏi Git, không đưa lên hoặc gửi cho người khác.

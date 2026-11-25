# QLDA · Web quản lý dự án và công việc cho nhóm

Web tiếng Việt thay thế bảng Google Sheets "QUẢN LÝ DỰ ÁN". Chạy trên Cloudflare Pages (giao diện + API qua Pages Functions) và Cloudflare D1 (cơ sở dữ liệu).

- Yêu cầu gốc: [`# Xây dựng web quản lý dự án.md`](%23%20X%C3%A2y%20d%E1%BB%B1ng%20web%20qu%E1%BA%A3n%20l%C3%BD%20d%E1%BB%B1%20%C3%A1n.md)
- Phương án đã duyệt và bản thiết kế: [`giai-doan-0/`](giai-doan-0/)
- Cấu trúc dữ liệu, quyền, triển khai: [`docs/`](docs/)

## Chạy thử trên máy bằng dữ liệu mẫu

Cần Node.js 20 trở lên. Không cần tài khoản Cloudflare.

```powershell
npm install
Copy-Item .dev.vars.example .dev.vars     # rồi sửa SESSION_SECRET thành chuỗi ngẫu nhiên
npm run db:reset:local                    # tạo D1 giả lập và nạp dữ liệu thử
npm run dev                               # build giao diện và chạy ở http://localhost:8788
```

Dữ liệu thử lấy từ Sheet (17 việc của dự án TD01, thêm dự án Q7-02 để thử phân quyền), định nghĩa trong [`seed/sample-data.json`](seed/sample-data.json):

| Vai trò | Cách vào |
|---|---|
| Thành viên TD01 | Mở `http://localhost:8788/p/thu-td01-k7Qm2xR9vLpA4tWz`, chọn tên |
| Thành viên Q7-02 | Mở `http://localhost:8788/p/thu-q702-Hn3cVb8RtZpq2Lsw` |
| Chủ web | Đăng nhập `chuweb` / `chuweb-thu-123` |
| Quản lý Q7-02 | Đăng nhập `quanly-b` / `quanly-thu-123` |

Các mật khẩu này chỉ có trong dữ liệu thử trên máy, không dùng cho web thật.

Kiểm tra nhanh API (khi `npm run dev` đang chạy trên dữ liệu vừa nạp lại):

```powershell
npm test
```

Khi sửa giao diện có thể chạy song song `npm run dev:ui` (Vite, tự tải lại) ở cổng 5173; API vẫn do `npm run dev` ở cổng 8788 phục vụ.

## Cấu trúc thư mục

```
src/            Giao diện React (views/ là các màn hình)
server/         API (Hono): app.ts, project.ts (trong dự án), admin.ts (chủ web), auth.ts, context.ts
functions/api/  Điểm vào Pages Functions, chuyển /api/* sang server/app.ts
shared/         Hằng số dùng chung cho giao diện và API (danh mục mặc định...)
migrations/     Cấu trúc D1 (SQL)
seed/           Dữ liệu thử và seed.sql sinh tự động
scripts/        Tạo seed, đặt lại D1 trên máy, tạo tài khoản chủ web, kiểm tra API
docs/           Tài liệu bàn giao
```

## Triển khai lên Cloudflare

Địa chỉ web thật: https://qlda-28d.pages.dev

Xem [`docs/trien-khai.md`](docs/trien-khai.md).

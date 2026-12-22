# Kiến trúc, dữ liệu và phân quyền

Tài liệu cho người tiếp quản mã nguồn. Bản gốc của phương án nằm ở [`giai-doan-0/phuong-an.md`](../giai-doan-0/phuong-an.md); dưới đây ghi những gì đã làm thật và các điểm khác so với phương án.

## Truy cập

- Thành viên mở link `/p/<mã>`. Giao diện gọi `POST /api/link`, máy chủ kiểm tra mã trong bảng `access_links` rồi cấp cookie `qlda_link` (HttpOnly, ký HMAC bằng `SESSION_SECRET`) chứa danh sách `{dự án, mã link, phiên bản}`.
- Mỗi request kiểm tra lại phiên bản link trong D1, nên "Đổi link" (tăng `version`) làm cookie cũ hết hiệu lực ngay.
- Người vào bằng link chọn tên; giao diện gửi mã người qua header `X-Actor`, máy chủ kiểm tra người đó là thành viên đang hoạt động của dự án rồi mới ghi lịch sử.
- Người quản lý và chủ web đăng nhập bằng tài khoản riêng (bảng `accounts`, mật khẩu PBKDF2-SHA256 100.000 vòng), phiên lưu trong bảng `sessions`, cookie `qlda_sess`. Khi đã đăng nhập, thao tác được ghi bằng tên tài khoản.
- Request thay đổi dữ liệu phải là JSON và cùng nguồn (kiểm tra `Origin`) để chống CSRF.

## Phân quyền ở máy chủ

Hàm `levelFor` trong `server/context.ts` trả về `owner`, `manager`, `member` hoặc không có quyền. Các quy tắc chính (đã có bài kiểm tra trong `scripts/smoke-test.mjs`):

- Thành viên: xem dự án, thêm việc và việc con (một cấp), nhận việc, chuyển việc cho thành viên cùng dự án, đổi trạng thái, báo hoàn thành, lưu trữ và khôi phục việc (tab Lưu trữ), thêm mục tiếp nhận, thêm Thông tin và Quy ước dự án (ghi tên người thêm), gửi góp ý.
- Chỉ người quản lý dự án (hoặc chủ web): duyệt và trả lại việc, xóa việc, sửa Danh mục, thành viên, xem và đổi link.
- Chỉ chủ web: sửa và xóa Thông tin, Quy ước dự án, tạo dự án, cấp quyền người quản lý, tạo tài khoản, đổi trạng thái góp ý, xuất dữ liệu, nhập CSV.

## Chống ghi đè

Mỗi việc có cột `version`. `PATCH` phải gửi kèm `version` đang thấy; lệch thì máy chủ trả 409 kèm bản mới nhất, giao diện thay bản cũ và báo cho người dùng. Lịch sử chỉ được ghi khi lệnh cập nhật thành công.

## Trạng thái và tiến độ

Tính ở giao diện trong `src/logic.ts`, dựa trên trường `meaning` của danh mục (không dựa vào tên hiển thị):

| Trạng thái | Người kiểm | Hiển thị |
|---|---|---|
| done | done | Hoàn thành |
| done | trống | Chờ duyệt |
| done | rework | Cần cập nhật |
| paused | | Tạm dừng (không tính quá hạn) |
| doing | | Đang thực hiện |
| trống | | Chưa xác định |

Tiến độ dự án = việc gốc Hoàn thành / tổng việc gốc chưa lưu trữ.

## Lưu trữ

Lưu trữ việc cha thì các việc con đang dùng đi theo, cùng giá trị `archived_at`. Khôi phục việc cha chỉ đưa về các việc con cùng mốc đó; việc con đã lưu trữ riêng từ trước vẫn ở tab Lưu trữ. Khôi phục một việc con khi việc cha còn lưu trữ thì việc cha được khôi phục theo. Việc con chưa có `archived_at` nhưng việc cha đã lưu trữ (dữ liệu cũ) được giao diện coi là đã lưu trữ.

## Hạng mục

- Hạng mục (ví dụ C1, C2, C3) là danh mục `kind = 'section'` của từng dự án, người quản lý thêm và đổi tên ở Quản lý dự án → Danh mục. Dự án không có hạng mục nào thì web không hiện gì liên quan.
- `tasks.section_id` (migration 0010). Việc con luôn theo hạng mục của việc cha: máy chủ lấy hạng mục của việc cha khi tạo việc con, từ chối đổi hạng mục riêng cho việc con, và đổi hạng mục của việc cha thì cập nhật luôn việc con (không tăng `version` của việc con vì giao diện đọc hạng mục việc con qua việc cha, `secOf` trong `src/project.tsx`).
- `POST /p/:pid/sections/:cid/assign-unset` (người quản lý): gán mọi việc chưa có hạng mục vào một hạng mục, ghi lịch sử cho việc gốc. Dùng cho việc cũ và việc nhập từ Sheet không có cột Hạng mục.
- Nhập từ Sheet đọc cột "Hạng mục" nếu có; không có cột thì giữ nguyên hạng mục đang có của việc.
- Màu hạng mục theo thứ tự trong danh mục (`secColor` trong `src/ui.tsx`).
- Tổng quan: bộ chọn Hạng mục lọc mọi số liệu; khi xem tất cả có thêm bảng Tiến độ theo hạng mục. Cột "Đang làm ở" của bảng nhân sự tính trên toàn dự án (việc đang làm, cần cập nhật, chờ duyệt, chưa xác định; không tính tạm dừng) để thấy ai đang làm nhiều hạng mục cùng lúc.
- Bảng Công việc: hàng tab theo hạng mục; tab Tất cả chia bảng thành khối theo hạng mục. Link `cong-viec?hm=<mã hạng mục>` mở sẵn một hạng mục (Tổng quan dùng khi bấm thẻ KPI).

## Khác với phương án Giai đoạn 0

- Giao diện dùng CSS thuần (lấy từ bản thiết kế đã duyệt) thay cho Tailwind, để giữ đúng giao diện đã duyệt và bớt một thư viện.
- Mã link được lưu nguyên văn trong D1 (phương án ghi lưu bản băm) để người quản lý xem và sao chép lại link bất cứ lúc nào. Ai đọc được D1 thì cũng đã đọc được toàn bộ dữ liệu, nên việc băm không thêm bảo vệ đáng kể.
- Chưa có sao lưu định kỳ qua GitHub Actions (cần kho GitHub trước).
- "Mới được giao" được nhớ theo từng thiết bị (localStorage), không lưu ở máy chủ.
- Không làm giao diện riêng cho điện thoại (chủ web quyết định); web dùng trên trình duyệt máy tính.

## Nhập từ Google Sheets

Có hai cách, cùng dùng một bộ đọc:

- Quản trị → Nhập từ Google Sheet: dán link của tab "Danh sách công việc" (link có `gid=`). Sheet phải bật chia sẻ "Bất kỳ ai có đường liên kết" quyền Người xem. Máy chủ chỉ lấy mã Sheet và mã tab từ link rồi tải `docs.google.com/spreadsheets/d/<mã>/export?format=csv&gid=<tab>`, không gọi tới địa chỉ khác. `external_ref = gsheet:<mã Sheet>:<tab>:<số dòng>`. Giao diện nhớ link đã dùng cho từng dự án (localStorage) để lần sau bấm là nhập lại.
- Quản trị → Nhập CSV: dùng khi không muốn mở chia sẻ Sheet.

Nhập bằng link và bằng file CSV có `external_ref` khác nhau, nên đừng dùng cả hai cách cho cùng một Sheet (sẽ tạo việc trùng).

Bộ đọc tìm dòng tiêu đề có cột "Tên công việc", ánh xạ theo tên cột. Với file CSV, mỗi dòng có `external_ref = <tên file>:<số dòng>`. Nhập lại cùng link hoặc cùng file sẽ cập nhật thay vì tạo mới. Người phụ trách chưa có sẽ được thêm vào dự án; giá trị ngoài Danh mục để trống và có trong báo cáo.

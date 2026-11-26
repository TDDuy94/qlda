-- Dự án mẫu: khi chủ web tạo dự án mới, web sao chép cấu trúc của dự án mẫu
-- (danh mục, Thông tin & Quy ước, thành viên và người quản lý). Mỗi lúc chỉ có một dự án mẫu.
ALTER TABLE projects ADD COLUMN is_template INTEGER NOT NULL DEFAULT 0;

-- Chủ web chọn dự án TVP (mã 2023-002) làm mẫu. Trên máy thử không có mã này thì câu lệnh không đổi gì.
UPDATE projects SET is_template = 1 WHERE code = '2023-002';

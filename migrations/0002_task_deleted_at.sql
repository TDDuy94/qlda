-- Xóa mềm công việc: người quản lý xóa việc đã lưu trữ hoặc đã hoàn thành.
-- Việc có deleted_at bị ẩn khỏi mọi màn hình nhưng vẫn nằm trong bản xuất dữ liệu cùng lịch sử thay đổi.
ALTER TABLE tasks ADD COLUMN deleted_at TEXT;

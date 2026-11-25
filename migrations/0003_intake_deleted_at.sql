-- Xóa mềm mục tiếp nhận (người quản lý). Mục có deleted_at bị ẩn khỏi web nhưng vẫn nằm trong bản xuất dữ liệu.
ALTER TABLE intakes ADD COLUMN deleted_at TEXT;

-- Mục đang ghi "Đã tạo việc" mà mọi việc tạo từ nó đã bị xóa thì quay về "Chưa xử lý".
UPDATE intakes SET status = 'new'
WHERE status = 'task'
  AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.intake_id = intakes.id AND t.deleted_at IS NULL);

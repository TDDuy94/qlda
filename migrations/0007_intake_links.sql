-- Tài liệu liên quan (link, đường dẫn thư mục server) cho mục tiếp nhận, lưu dạng mảng JSON như tasks.links.
ALTER TABLE intakes ADD COLUMN links TEXT NOT NULL DEFAULT '[]';

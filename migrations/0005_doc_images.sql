-- Hình ảnh chèn vào nội dung Thông tin & Quy ước. Ảnh được thu nhỏ ở trình duyệt trước khi tải lên
-- và lưu thẳng trong D1. Nội dung tham chiếu ảnh bằng dấu [[img:<id>]] trên một dòng riêng.
CREATE TABLE doc_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  mime       TEXT NOT NULL,
  data       BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_doc_images_project ON doc_images(project_id);

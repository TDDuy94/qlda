-- Thành viên được thêm Thông tin & Quy ước; ghi lại tên người thêm để chủ web rà soát.
ALTER TABLE project_docs ADD COLUMN created_by TEXT NOT NULL DEFAULT '';

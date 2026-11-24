-- Cấu trúc dữ liệu ban đầu của web QLDA.
-- Thời gian lưu dạng chuỗi ISO (UTC); ngày công việc lưu dạng YYYY-MM-DD.

CREATE TABLE projects (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'active',          -- active | closed
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  archived_at TEXT
);

-- Link truy cập. member_id trống = link chung của dự án; có giá trị = link cá nhân (dành cho sau này).
CREATE TABLE access_links (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id  INTEGER NOT NULL REFERENCES projects(id),
  token       TEXT NOT NULL UNIQUE,
  version     INTEGER NOT NULL DEFAULT 1,
  member_id   INTEGER REFERENCES people(id),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  revoked_at  TEXT
);
CREATE INDEX idx_access_links_project ON access_links(project_id);

-- Danh sách nhân sự chung của nhóm.
CREATE TABLE people (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  name    TEXT NOT NULL UNIQUE,
  active  INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE project_members (
  project_id INTEGER NOT NULL REFERENCES projects(id),
  person_id  INTEGER NOT NULL REFERENCES people(id),
  role       TEXT NOT NULL DEFAULT 'member',           -- member | manager
  active     INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (project_id, person_id)
);

-- Tài khoản đăng nhập của người quản lý và chủ web.
CREATE TABLE accounts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id     INTEGER NOT NULL REFERENCES people(id),
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_owner      INTEGER NOT NULL DEFAULT 0,
  active        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  expires_at TEXT NOT NULL
);

-- Danh mục theo dự án. meaning là ý nghĩa cố định dùng để tính toán:
--   kind=status:   doing | done | paused
--   kind=review:   done | rework
--   kind=priority: thứ hạng dạng số ('1' cao nhất)
CREATE TABLE categories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  kind       TEXT NOT NULL,
  value      TEXT NOT NULL,
  meaning    TEXT NOT NULL DEFAULT '',
  sort       INTEGER NOT NULL DEFAULT 0,
  active     INTEGER NOT NULL DEFAULT 1,
  UNIQUE (project_id, kind, value)
);

CREATE TABLE intakes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id  INTEGER NOT NULL REFERENCES projects(id),
  kind        TEXT NOT NULL,                           -- yeu_cau_kh | phan_hoi_kh | noi_bo
  content     TEXT NOT NULL,
  source      TEXT NOT NULL DEFAULT 'zalo',
  zalo_group  TEXT NOT NULL DEFAULT '',
  sender      TEXT NOT NULL DEFAULT '',
  occurred_at TEXT,
  status      TEXT NOT NULL DEFAULT 'new',             -- new | task | ack
  created_by  TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_intakes_project ON intakes(project_id);

CREATE TABLE tasks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id   INTEGER NOT NULL REFERENCES projects(id),
  parent_id    INTEGER REFERENCES tasks(id),
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  assignee_id  INTEGER REFERENCES people(id),
  priority_id  INTEGER REFERENCES categories(id),
  status_id    INTEGER REFERENCES categories(id),
  review_id    INTEGER REFERENCES categories(id),
  review_note  TEXT NOT NULL DEFAULT '',
  start_date   TEXT,
  due_date     TEXT,
  note         TEXT NOT NULL DEFAULT '',               -- cột "Lưu ý" trong Sheet
  blocker      TEXT NOT NULL DEFAULT '',               -- vướng mắc
  links        TEXT NOT NULL DEFAULT '[]',             -- mảng JSON các đường dẫn tài liệu
  intake_id    INTEGER REFERENCES intakes(id),
  external_ref TEXT UNIQUE,                            -- mã dòng nguồn khi nhập từ Sheet
  version      INTEGER NOT NULL DEFAULT 1,
  created_by   TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  archived_at  TEXT
);
CREATE INDEX idx_tasks_project ON tasks(project_id);
CREATE INDEX idx_tasks_parent ON tasks(parent_id);

-- Lịch sử thay đổi. Chuyển việc là sự kiện field = 'assignee_id'.
CREATE TABLE task_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id    INTEGER NOT NULL REFERENCES tasks(id),
  field      TEXT NOT NULL,
  old_value  TEXT,
  new_value  TEXT,
  actor_name TEXT NOT NULL,
  actor_kind TEXT NOT NULL,                            -- member | manager | owner | import
  at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_task_events_task ON task_events(task_id);

CREATE TABLE project_docs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  kind       TEXT NOT NULL,                            -- info | convention
  content    TEXT NOT NULL,
  url        TEXT NOT NULL DEFAULT '',
  sort       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE feedback (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER REFERENCES projects(id),
  kind       TEXT NOT NULL DEFAULT 'de_xuat',          -- loi | de_xuat
  content    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'Mới',              -- Mới | Đang xem xét | Đã xử lý
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

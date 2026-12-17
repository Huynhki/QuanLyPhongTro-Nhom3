-- =====================================================================================
-- DỰNG LẠI từ tài liệu "Thiết kế dữ liệu" (dulieu.txt), KHÔNG PHẢI TỆP GỐC schema.sql.
-- 39 bảng, 9 view, EXCLUDE gist (btree_gist), unique từng phần, trigger (kể cả hoãn).
-- CHƯA LÀM / RÚT GỌN so với tài liệu:
--  * ct_giaodich_coc_khop, ct_quyettoan_khop (quyết toán cọc khớp sổ giao dịch): CHƯA có (chỉ có ck_qtc_cong_thuc).
--  * ct_hopdong_thanh_vien / ct_thanhvien_hop_le: kiểm đại diện + sức chứa tại các mốc joined_on/left_on (rút gọn).
--  * tg_chiso: kiểm tổng đoạn đo chỉ ở dòng hóa đơn; không có trigger riêng cho dòng đã xóa.
--  * COMMENT ON cho bảng/cột (mô tả tiếng Việt): CHƯA có. Tên ràng buộc mặc định có thể khác bản gốc.
--  * Số trigger/ràng buộc không đạt đúng số liệu của tài liệu (50 trigger, 206 CK...).
-- =====================================================================================
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ===== Hàm dùng chung =====
CREATE FUNCTION ngay_hien_tai() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('app.today', true), '')::date, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) $$;
CREATE FUNCTION fn_co_ly_do(p text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(p IS NOT NULL AND char_length(btrim(p)) >= 3, false) $$;
CREATE FUNCTION fn_ngay_nhac_hop_le(a smallint[]) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(array_length(a,1) BETWEEN 1 AND 5 AND NOT EXISTS (SELECT 1 FROM unnest(a) x WHERE x IS NULL OR x < 0 OR x > 30), false) $$;
CREATE FUNCTION fn_moc_ky_hop_le(d date, anchor smallint) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT extract(day FROM d)::int = LEAST(anchor, extract(day FROM (date_trunc('month', d::timestamp) + interval '1 month - 1 day'))::int) $$;
CREATE FUNCTION fn_giu_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.version IS DISTINCT FROM OLD.version + 1 THEN
    RAISE EXCEPTION 'Xung đột phiên bản (% -> %)', OLD.version, NEW.version USING ERRCODE = 'P0409';
  END IF;
  NEW.updated_at := now(); RETURN NEW;
END $$;
CREATE FUNCTION fn_chi_them() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Bảng % chỉ được thêm, không sửa/xóa', TG_TABLE_NAME USING ERRCODE = 'P0403'; END $$;

-- ===== M1 =====
CREATE TABLE taikhoan (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  role text NOT NULL CONSTRAINT ck_taikhoan_vai_tro CHECK (role IN ('chu_tro','nguoi_thue')),
  login_name text NOT NULL CONSTRAINT ck_taikhoan_ten CHECK (char_length(login_name) BETWEEN 3 AND 150 AND login_name = btrim(login_name)),
  password_hash text NOT NULL,
  status text NOT NULL DEFAULT 'hoat_dong' CONSTRAINT ck_taikhoan_trang_thai CHECK (status IN ('hoat_dong','khoa')),
  must_change_password boolean NOT NULL DEFAULT false,
  password_changed_at timestamptz, last_login_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_taikhoan_id_vai_tro UNIQUE (id, role)
);
CREATE UNIQUE INDEX uq_taikhoan_ten_dn ON taikhoan (lower(login_name));

CREATE TABLE phien (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id bigint NOT NULL REFERENCES taikhoan(id),
  token_hash bytea NOT NULL UNIQUE CONSTRAINT ck_phien_token CHECK (octet_length(token_hash) = 32),
  csrf_hash bytea NOT NULL CHECK (octet_length(csrf_hash) = 32),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  absolute_expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_reason text CHECK (revoked_reason IN ('dang_xuat','doi_mat_khau','khoa_tai_khoan','het_han','quan_tri')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_phien_thu_hoi CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL) AND (revoked_at IS NULL OR revoked_at >= created_at)),
  CONSTRAINT ck_phien_han CHECK (absolute_expires_at > created_at AND last_used_at >= created_at)
);
CREATE INDEX ix_phien_tai_khoan_con_hieu_luc ON phien (account_id) WHERE revoked_at IS NULL;
CREATE INDEX ix_phien_dung_cuoi ON phien (last_used_at);

CREATE TABLE chutro (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id bigint NOT NULL UNIQUE,
  account_role text NOT NULL DEFAULT 'chu_tro' CHECK (account_role = 'chu_tro'),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 100),
  phone text CHECK (char_length(phone) BETWEEN 6 AND 20),
  contact_email text,
  payment_note text CHECK (char_length(payment_note) <= 500),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_chutro_tai_khoan FOREIGN KEY (account_id, account_role) REFERENCES taikhoan(id, role),
  CONSTRAINT uq_chutro_id_tai_khoan UNIQUE (id, account_id)
);

CREATE TABLE cauhinh_chutro (
  owner_id bigint PRIMARY KEY REFERENCES chutro(id),
  contract_reminder_days smallint[] NOT NULL DEFAULT '{7,3}',
  invoice_reminder_days smallint[] NOT NULL DEFAULT '{7,3}',
  default_payment_due_days smallint NOT NULL DEFAULT 5 CHECK (default_payment_due_days BETWEEN 0 AND 60),
  email_enabled boolean NOT NULL DEFAULT false,
  timezone text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_cauhinh_nhac_hd CHECK (fn_ngay_nhac_hop_le(contract_reminder_days)),
  CONSTRAINT ck_cauhinh_nhac_hoadon CHECK (fn_ngay_nhac_hop_le(invoice_reminder_days))
);

CREATE TABLE tep_dinhkem (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  storage_key uuid NOT NULL UNIQUE,
  original_name text NOT NULL CHECK (char_length(original_name) BETWEEN 1 AND 255),
  media_type text NOT NULL CONSTRAINT ck_tep_loai CHECK (media_type IN ('image/jpeg','image/png','image/webp','application/pdf')),
  size_bytes integer NOT NULL CONSTRAINT ck_tep_dung_luong CHECK (size_bytes BETWEEN 1 AND 5242880),
  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),
  purpose text NOT NULL CHECK (purpose IN ('anh_phong','chan_dung','giay_to_dinh_danh','anh_yeu_cau','chung_tu_chi')),
  access_class text NOT NULL DEFAULT 'rieng_tu' CHECK (access_class IN ('nguoi_thue_lien_ket','rieng_tu')),
  uploaded_by bigint NOT NULL REFERENCES taikhoan(id),
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CONSTRAINT ck_tep_anh_phai_la_anh CHECK (purpose NOT IN ('anh_phong','chan_dung','anh_yeu_cau') OR media_type LIKE 'image/%'),
  CONSTRAINT ck_tep_cong_bo_chi_anh_phong CHECK (purpose = 'anh_phong' OR access_class = 'rieng_tu'),
  CONSTRAINT uq_tep_id_chu_muc_dich UNIQUE (id, owner_id, purpose)
);
CREATE INDEX ix_tep_chu_muc_dich ON tep_dinhkem (owner_id, purpose) WHERE archived_at IS NULL;

CREATE TABLE nguoithue (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 100),
  date_of_birth date CHECK (date_of_birth >= DATE '1900-01-01'),
  hometown text,
  id_type text CHECK (id_type IN ('cccd','cmnd','ho_chieu','khac')),
  id_number text CHECK (char_length(id_number) BETWEEN 5 AND 20),
  phone text CHECK (char_length(phone) BETWEEN 6 AND 20),
  email text, relative_contact text, note text,
  portrait_file_id bigint,
  portrait_purpose text NOT NULL DEFAULT 'chan_dung' CHECK (portrait_purpose = 'chan_dung'),
  id_file_id bigint,
  id_file_purpose text NOT NULL DEFAULT 'giay_to_dinh_danh' CHECK (id_file_purpose = 'giay_to_dinh_danh'),
  archived_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_nguoithue_id_cap CHECK ((id_type IS NULL) = (id_number IS NULL)),
  CONSTRAINT ck_nguoithue_cccd_12_so CHECK (id_type IS DISTINCT FROM 'cccd' OR id_number ~ '^[0-9]{12}$'),
  CONSTRAINT fk_nguoithue_chan_dung FOREIGN KEY (portrait_file_id, owner_id, portrait_purpose) REFERENCES tep_dinhkem(id, owner_id, purpose),
  CONSTRAINT fk_nguoithue_giay_to FOREIGN KEY (id_file_id, owner_id, id_file_purpose) REFERENCES tep_dinhkem(id, owner_id, purpose),
  CONSTRAINT uq_nguoithue_id_chu UNIQUE (id, owner_id)
);
CREATE UNIQUE INDEX uq_nguoithue_dinh_danh ON nguoithue (owner_id, id_type, id_number) WHERE id_number IS NOT NULL;
CREATE INDEX ix_nguoithue_ten ON nguoithue (owner_id, lower(full_name));
CREATE INDEX ix_nguoithue_dien_thoai ON nguoithue (owner_id, phone) WHERE phone IS NOT NULL;

CREATE TABLE lienket_taikhoan (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  tenant_id bigint NOT NULL,
  account_id bigint,
  account_role text NOT NULL DEFAULT 'nguoi_thue' CHECK (account_role = 'nguoi_thue'),
  status text NOT NULL DEFAULT 'da_moi' CHECK (status IN ('da_moi','cho_xac_nhan','da_xac_nhan','thu_hoi')),
  invite_code_hash bytea UNIQUE CHECK (octet_length(invite_code_hash) = 32),
  invite_expires_at timestamptz, accepted_at timestamptz, confirmed_at timestamptz,
  confirmed_by bigint REFERENCES taikhoan(id),
  revoked_at timestamptz, revoked_reason text,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_lienket_ho_so FOREIGN KEY (tenant_id, owner_id) REFERENCES nguoithue(id, owner_id),
  CONSTRAINT fk_lienket_tai_khoan FOREIGN KEY (account_id, account_role) REFERENCES taikhoan(id, role),
  CONSTRAINT ck_lienket_trang_thai CHECK (COALESCE(CASE status
    WHEN 'da_moi' THEN invite_code_hash IS NOT NULL AND invite_expires_at IS NOT NULL
    WHEN 'cho_xac_nhan' THEN account_id IS NOT NULL
    WHEN 'da_xac_nhan' THEN account_id IS NOT NULL AND confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL
    WHEN 'thu_hoi' THEN fn_co_ly_do(revoked_reason) AND revoked_at IS NOT NULL END, false)),
  CONSTRAINT uq_lienket_nhom UNIQUE (id, owner_id, tenant_id, account_id)
);
CREATE UNIQUE INDEX uq_lienket_mot_lien_ket_moi_ho_so ON lienket_taikhoan (tenant_id) WHERE status IN ('da_moi','cho_xac_nhan','da_xac_nhan');
CREATE UNIQUE INDEX uq_lienket_mot_ho_so_moi_chu ON lienket_taikhoan (owner_id, account_id) WHERE account_id IS NOT NULL AND status IN ('cho_xac_nhan','da_xac_nhan');
CREATE INDEX ix_lienket_tai_khoan ON lienket_taikhoan (account_id) WHERE status = 'da_xac_nhan';

CREATE TABLE nhatky (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint REFERENCES chutro(id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_account_id bigint REFERENCES taikhoan(id),
  actor_role text NOT NULL CHECK (actor_role IN ('chu_tro','nguoi_thue','he_thong')),
  action text NOT NULL, entity_type text NOT NULL, entity_id bigint,
  before_data jsonb, after_data jsonb, reason text, request_id uuid,
  CONSTRAINT ck_nhatky_ly_do CHECK (CASE WHEN action ~ '\.(huy|dao_thu|mo_lai|thay_the)$' THEN fn_co_ly_do(reason) ELSE true END)
);
CREATE INDEX ix_nhatky_chu_thoi_gian ON nhatky (owner_id, occurred_at DESC);
CREATE INDEX ix_nhatky_doi_tuong ON nhatky (entity_type, entity_id, occurred_at DESC);

CREATE TABLE daytro (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  code text NOT NULL CHECK (code ~ '^[A-Za-z0-9_-]{1,20}$'),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  address text NOT NULL, contact_name text, contact_phone text, note text,
  is_default boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_daytro_id_chu UNIQUE (id, owner_id)
);
CREATE UNIQUE INDEX uq_daytro_ma_trong_chu ON daytro (owner_id, lower(code));
CREATE UNIQUE INDEX uq_daytro_mot_mac_dinh ON daytro (owner_id) WHERE is_default;

CREATE TABLE tienich_day (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  branch_id bigint NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  description text,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_tienich_day FOREIGN KEY (branch_id, owner_id) REFERENCES daytro(id, owner_id),
  CONSTRAINT uq_tienich_ten UNIQUE (branch_id, name)
);

CREATE TABLE phong (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  branch_id bigint NOT NULL,
  code text NOT NULL CHECK (char_length(code) BETWEEN 1 AND 20),
  floor_no smallint, room_type text,
  area_m2 numeric(7,2) NOT NULL CHECK (area_m2 > 0),
  list_price bigint NOT NULL DEFAULT 0 CHECK (list_price >= 0),
  capacity smallint NOT NULL CHECK (capacity >= 1),
  description text,
  under_maintenance boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_phong_day FOREIGN KEY (branch_id, owner_id) REFERENCES daytro(id, owner_id),
  CONSTRAINT uq_phong_ma_trong_day UNIQUE (branch_id, code),
  CONSTRAINT uq_phong_id_chu UNIQUE (id, owner_id),
  CONSTRAINT uq_phong_id_day UNIQUE (id, branch_id)
);

-- ===== M2 =====
CREATE TABLE hopdong (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  code text NOT NULL CHECK (char_length(code) BETWEEN 3 AND 30),
  room_id bigint NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  actual_end_date date,
  stay_range daterange GENERATED ALWAYS AS (daterange(start_date, COALESCE(actual_end_date, end_date + 1), '[)')) STORED,
  period_anchor_day smallint NOT NULL CHECK (period_anchor_day BETWEEN 1 AND 31),
  note text,
  cancelled_at timestamptz, cancelled_by bigint REFERENCES taikhoan(id), cancel_reason text,
  ended_at timestamptz, ended_by bigint REFERENCES taikhoan(id),
  created_by bigint REFERENCES taikhoan(id),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_hopdong_ngay CHECK (end_date >= start_date AND (actual_end_date IS NULL OR actual_end_date >= start_date)),
  CONSTRAINT ck_hopdong_huy CHECK ((cancelled_at IS NULL AND cancel_reason IS NULL) OR (cancelled_at IS NOT NULL AND fn_co_ly_do(cancel_reason) AND ended_at IS NULL)),
  CONSTRAINT fk_hopdong_phong FOREIGN KEY (room_id, owner_id) REFERENCES phong(id, owner_id),
  CONSTRAINT uq_hopdong_ma UNIQUE (owner_id, code),
  CONSTRAINT uq_hopdong_id_chu UNIQUE (id, owner_id),
  CONSTRAINT uq_hopdong_id_phong UNIQUE (id, room_id),
  CONSTRAINT uq_hopdong_id_ngay_goc UNIQUE (id, period_anchor_day),
  CONSTRAINT ex_hopdong_khong_giao_nhau EXCLUDE USING gist (room_id WITH =, stay_range WITH &&) WHERE (cancelled_at IS NULL)
);
CREATE INDEX ix_hopdong_chu_phong ON hopdong (owner_id, room_id);

CREATE TABLE dieukhoan_hopdong (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  contract_id bigint NOT NULL,
  version_no integer NOT NULL CHECK (version_no >= 1),
  effective_from date NOT NULL,
  monthly_rent bigint NOT NULL CHECK (monthly_rent >= 0),
  deposit_agreed bigint NOT NULL DEFAULT 0 CHECK (deposit_agreed >= 0),
  payment_due_days smallint NOT NULL CHECK (payment_due_days BETWEEN 0 AND 60),
  change_reason text,
  created_by bigint REFERENCES taikhoan(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_dieukhoan_ly_do CHECK (version_no = 1 OR fn_co_ly_do(change_reason)),
  CONSTRAINT fk_dieukhoan_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT uq_dieukhoan_phien_ban UNIQUE (contract_id, version_no),
  CONSTRAINT uq_dieukhoan_ngay_ap_dung UNIQUE (contract_id, effective_from),
  CONSTRAINT uq_dieukhoan_id_chu UNIQUE (id, owner_id)
);

CREATE TABLE dichvu (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  service_type text NOT NULL CHECK (service_type IN ('dien','nuoc','khac')),
  billing_method text NOT NULL CHECK (billing_method IN ('theo_chi_so','theo_phong','theo_nguoi')),
  unit text NOT NULL,
  archived_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_dichvu_don_vi_cach_tinh CHECK (COALESCE(
    (service_type = 'dien' AND billing_method = 'theo_chi_so' AND unit = 'kWh') OR
    (service_type = 'nuoc' AND billing_method = 'theo_chi_so' AND unit = 'm³') OR
    (service_type = 'khac' AND ((billing_method = 'theo_phong' AND unit = 'phòng/kỳ') OR (billing_method = 'theo_nguoi' AND unit = 'người/kỳ'))), false)),
  CONSTRAINT uq_dichvu_id_chu UNIQUE (id, owner_id),
  CONSTRAINT uq_dichvu_id_chu_cach_tinh UNIQUE (id, owner_id, billing_method)
);
CREATE UNIQUE INDEX uq_dichvu_ten ON dichvu (owner_id, lower(name));

CREATE TABLE banggia_dichvu (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  branch_id bigint NOT NULL, service_id bigint NOT NULL,
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  effective_from date NOT NULL, effective_to date,
  valid_range daterange GENERATED ALWAYS AS (daterange(effective_from, effective_to, '[)')) STORED,
  note text,
  created_by bigint REFERENCES taikhoan(id),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_banggia_khoang CHECK (effective_to IS NULL OR effective_to > effective_from),
  CONSTRAINT fk_banggia_day FOREIGN KEY (branch_id, owner_id) REFERENCES daytro(id, owner_id),
  CONSTRAINT fk_banggia_dich_vu FOREIGN KEY (service_id, owner_id) REFERENCES dichvu(id, owner_id),
  CONSTRAINT ex_banggia_khong_giao_nhau EXCLUDE USING gist (branch_id WITH =, service_id WITH =, valid_range WITH &&)
);

CREATE TABLE dieukhoan_dichvu (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  terms_id bigint NOT NULL, service_id bigint NOT NULL,
  service_name text NOT NULL,
  service_type text NOT NULL CHECK (service_type IN ('dien','nuoc','khac')),
  billing_method text NOT NULL CHECK (billing_method IN ('theo_chi_so','theo_phong','theo_nguoi')),
  unit text NOT NULL,
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_dkdv_dich_vu FOREIGN KEY (service_id, owner_id) REFERENCES dichvu(id, owner_id),
  CONSTRAINT fk_dkdv_dieu_khoan FOREIGN KEY (terms_id, owner_id) REFERENCES dieukhoan_hopdong(id, owner_id),
  CONSTRAINT uq_dkdv_moi_dich_vu UNIQUE (terms_id, service_id)
);

CREATE TABLE thanhvien_hopdong (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  contract_id bigint NOT NULL, tenant_id bigint NOT NULL,
  relation text,
  is_representative boolean NOT NULL DEFAULT false,
  joined_on date NOT NULL, left_on date,
  stay_range daterange GENERATED ALWAYS AS (daterange(joined_on, left_on, '[)')) STORED,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_thanhvien_ngay CHECK (left_on IS NULL OR left_on > joined_on),
  CONSTRAINT fk_thanhvien_ho_so FOREIGN KEY (tenant_id, owner_id) REFERENCES nguoithue(id, owner_id),
  CONSTRAINT fk_thanhvien_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT ex_thanhvien_mot_dai_dien EXCLUDE USING gist (contract_id WITH =, stay_range WITH &&) WHERE (is_representative),
  CONSTRAINT ex_thanhvien_khong_trung_nguoi EXCLUDE USING gist (contract_id WITH =, tenant_id WITH =, stay_range WITH &&)
);
CREATE INDEX ix_thanhvien_ho_so ON thanhvien_hopdong (tenant_id);

CREATE TABLE lichsu_hopdong (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  contract_id bigint NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('lap','sua_thong_tin','gia_han','doi_dieu_khoan','doi_thanh_vien','ket_thuc','huy')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_account_id bigint NOT NULL REFERENCES taikhoan(id),
  terms_version_no integer, previous_end_date date, new_end_date date,
  details jsonb, reason text,
  CONSTRAINT ck_lichsu_hd_ly_do CHECK (event_type NOT IN ('gia_han','doi_dieu_khoan','huy') OR fn_co_ly_do(reason)),
  CONSTRAINT ck_lichsu_hd_gia_han CHECK (event_type <> 'gia_han' OR (new_end_date IS NOT NULL AND previous_end_date IS NOT NULL AND new_end_date > previous_end_date)),
  CONSTRAINT fk_lichsu_hd_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id)
);
CREATE INDEX ix_lichsu_hd_hop_dong ON lichsu_hopdong (contract_id, occurred_at DESC);

CREATE TABLE kythue (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  contract_id bigint NOT NULL, room_id bigint NOT NULL, anchor_day smallint NOT NULL,
  period_start date NOT NULL, period_end date NOT NULL,
  period_range daterange GENERATED ALWAYS AS (daterange(period_start, period_end, '[)')) STORED,
  period_days smallint GENERATED ALWAYS AS ((period_end - period_start)::smallint) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_kythue_moc_dau CHECK (fn_moc_ky_hop_le(period_start, anchor_day)),
  CONSTRAINT ck_kythue_moc_cuoi CHECK (fn_moc_ky_hop_le(period_end, anchor_day)),
  CONSTRAINT ck_kythue_do_dai CHECK (period_end > period_start AND period_end - period_start BETWEEN 28 AND 31),
  CONSTRAINT fk_kythue_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT fk_kythue_ngay_ky FOREIGN KEY (contract_id, anchor_day) REFERENCES hopdong(id, period_anchor_day),
  CONSTRAINT fk_kythue_phong FOREIGN KEY (contract_id, room_id) REFERENCES hopdong(id, room_id),
  CONSTRAINT uq_kythue_moi_moc UNIQUE (contract_id, period_start),
  CONSTRAINT uq_kythue_id_hd_phong UNIQUE (id, contract_id, room_id),
  CONSTRAINT uq_kythue_id_moc UNIQUE (id, period_start, period_end),
  CONSTRAINT uq_kythue_id_chu UNIQUE (id, owner_id),
  CONSTRAINT ex_kythue_khong_giao_nhau EXCLUDE USING gist (contract_id WITH =, period_range WITH &&)
);

CREATE TABLE chiso_diennuoc (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  contract_id bigint NOT NULL, period_id bigint NOT NULL, room_id bigint NOT NULL, service_id bigint NOT NULL,
  billing_method text NOT NULL DEFAULT 'theo_chi_so' CHECK (billing_method = 'theo_chi_so'),
  segment_no smallint NOT NULL DEFAULT 1 CHECK (segment_no >= 1),
  reading_start numeric(12,3) NOT NULL CHECK (reading_start >= 0),
  reading_end numeric(12,3),
  usage_qty numeric(12,3) GENERATED ALWAYS AS (reading_end - reading_start) STORED,
  read_on date,
  status text NOT NULL DEFAULT 'nhap' CHECK (status IN ('nhap','da_chot')),
  source text NOT NULL DEFAULT 'thu_cong' CHECK (source IN ('thu_cong','thiet_bi')),
  meter_change_note text,
  recorded_by bigint REFERENCES taikhoan(id),
  finalized_at timestamptz, finalized_by bigint REFERENCES taikhoan(id),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_chiso_cuoi_khong_nho_hon_dau CHECK (reading_end IS NULL OR reading_end >= reading_start),
  CONSTRAINT ck_chiso_thay_dong_ho CHECK (segment_no = 1 OR fn_co_ly_do(meter_change_note)),
  CONSTRAINT ck_chiso_chot CHECK (status = 'nhap' OR (reading_end IS NOT NULL AND finalized_at IS NOT NULL)),
  CONSTRAINT fk_chiso_dich_vu FOREIGN KEY (service_id, owner_id, billing_method) REFERENCES dichvu(id, owner_id, billing_method),
  CONSTRAINT fk_chiso_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT fk_chiso_ky FOREIGN KEY (period_id, contract_id, room_id) REFERENCES kythue(id, contract_id, room_id),
  CONSTRAINT uq_chiso_phong_dich_vu_ky UNIQUE (room_id, service_id, period_id, segment_no),
  CONSTRAINT uq_chiso_id_chu UNIQUE (id, owner_id)
);
CREATE INDEX ix_chiso_hop_dong_ky ON chiso_diennuoc (contract_id, period_id);

-- ===== M3 =====
CREATE TABLE hoadon (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  code text,
  contract_id bigint NOT NULL, period_id bigint NOT NULL, room_id bigint NOT NULL, branch_id bigint NOT NULL,
  status text NOT NULL DEFAULT 'nhap' CHECK (status IN ('nhap','phat_hanh','huy')),
  period_start date NOT NULL, period_end date NOT NULL,
  stay_from date NOT NULL, stay_to date NOT NULL,
  stay_days smallint NOT NULL,
  due_date date NOT NULL, due_note text,
  total_amount bigint NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  issued_on date, issued_at timestamptz, issued_by bigint REFERENCES taikhoan(id),
  replaces_invoice_id bigint,
  cancelled_at timestamptz, cancelled_by bigint REFERENCES taikhoan(id), cancel_reason text,
  created_by bigint REFERENCES taikhoan(id),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_hoadon_khoang CHECK (stay_to > stay_from AND stay_days = stay_to - stay_from AND stay_days >= 1 AND due_date >= stay_from),
  CONSTRAINT ck_hoadon_vong_doi CHECK (COALESCE(CASE status
    WHEN 'nhap' THEN issued_at IS NULL AND cancelled_at IS NULL
    WHEN 'phat_hanh' THEN issued_at IS NOT NULL AND issued_on IS NOT NULL AND code IS NOT NULL AND cancelled_at IS NULL
    WHEN 'huy' THEN cancelled_at IS NOT NULL AND fn_co_ly_do(cancel_reason) END, false)),
  CONSTRAINT fk_hoadon_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT fk_hoadon_ky FOREIGN KEY (period_id, contract_id, room_id) REFERENCES kythue(id, contract_id, room_id),
  CONSTRAINT fk_hoadon_moc_ky FOREIGN KEY (period_id, period_start, period_end) REFERENCES kythue(id, period_start, period_end),
  CONSTRAINT fk_hoadon_phong_day FOREIGN KEY (room_id, branch_id) REFERENCES phong(id, branch_id),
  CONSTRAINT uq_hoadon_id_chu UNIQUE (id, owner_id),
  CONSTRAINT uq_hoadon_id_day UNIQUE (id, branch_id),
  CONSTRAINT uq_hoadon_id_tong UNIQUE (id, total_amount),
  CONSTRAINT uq_hoadon_id_hd UNIQUE (id, contract_id),
  CONSTRAINT uq_hoadon_id_hd_ky UNIQUE (id, contract_id, period_id),
  CONSTRAINT uq_hoadon_ma UNIQUE (owner_id, code),
  CONSTRAINT fk_hoadon_thay_the FOREIGN KEY (replaces_invoice_id, contract_id, period_id) REFERENCES hoadon(id, contract_id, period_id)
);
CREATE UNIQUE INDEX uq_hoadon_ky_chua_huy ON hoadon (contract_id, period_id) WHERE status <> 'huy';
CREATE UNIQUE INDEX uq_hoadon_bi_thay_the ON hoadon (replaces_invoice_id) WHERE replaces_invoice_id IS NOT NULL;
CREATE INDEX ix_hoadon_chu_trang_thai_han ON hoadon (owner_id, status, due_date);
CREATE INDEX ix_hoadon_day_ky ON hoadon (owner_id, branch_id, period_start);
CREATE INDEX ix_hoadon_hop_dong_ky ON hoadon (contract_id, period_start DESC);

CREATE TABLE chitiet_hoadon (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  invoice_id bigint NOT NULL,
  line_no smallint NOT NULL CHECK (line_no >= 1),
  line_type text NOT NULL CHECK (line_type IN ('tien_phong','dien','nuoc','dich_vu_phong','dich_vu_nguoi')),
  description text NOT NULL,
  service_id bigint, reading_id bigint, unit text,
  quantity numeric(12,3) NOT NULL DEFAULT 1,
  unit_price numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  days_in_period smallint, days_charged smallint, persons_charged smallint,
  amount bigint NOT NULL CHECK (amount >= 0),
  CONSTRAINT ck_ct_hd_du_lieu_theo_loai CHECK (COALESCE(CASE line_type
    WHEN 'tien_phong' THEN service_id IS NULL AND reading_id IS NULL AND days_in_period IS NOT NULL AND days_charged IS NOT NULL AND persons_charged IS NULL
    WHEN 'dien' THEN service_id IS NOT NULL AND reading_id IS NOT NULL AND days_in_period IS NULL AND days_charged IS NULL AND persons_charged IS NULL
    WHEN 'nuoc' THEN service_id IS NOT NULL AND reading_id IS NOT NULL AND days_in_period IS NULL AND days_charged IS NULL AND persons_charged IS NULL
    WHEN 'dich_vu_phong' THEN service_id IS NOT NULL AND reading_id IS NULL AND days_in_period IS NOT NULL AND days_charged IS NOT NULL AND persons_charged IS NULL
    WHEN 'dich_vu_nguoi' THEN service_id IS NOT NULL AND reading_id IS NULL AND days_in_period IS NOT NULL AND days_charged IS NOT NULL AND persons_charged IS NOT NULL END, false)),
  CONSTRAINT ck_ct_hd_cong_thuc CHECK (COALESCE(CASE
    WHEN line_type IN ('dien','nuoc') THEN amount = round(unit_price * quantity)
    WHEN line_type IN ('tien_phong','dich_vu_phong') THEN quantity = 1 AND amount = round(unit_price * days_charged / days_in_period)
    WHEN line_type = 'dich_vu_nguoi' THEN quantity = 1 AND amount = round(unit_price * days_charged * persons_charged / days_in_period) END, false)),
  CONSTRAINT fk_ct_hd_hoa_don FOREIGN KEY (invoice_id, owner_id) REFERENCES hoadon(id, owner_id),
  CONSTRAINT fk_ct_hd_dich_vu FOREIGN KEY (service_id, owner_id) REFERENCES dichvu(id, owner_id),
  CONSTRAINT fk_ct_hd_chi_so FOREIGN KEY (reading_id, owner_id) REFERENCES chiso_diennuoc(id, owner_id),
  CONSTRAINT uq_ct_hd_dong UNIQUE (invoice_id, line_no)
);

CREATE TABLE thanhtoan (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  branch_id bigint NOT NULL, invoice_id bigint NOT NULL,
  kind text NOT NULL CHECK (kind IN ('thu','dao')),
  amount bigint NOT NULL CHECK (amount > 0),
  received_on date NOT NULL,
  method text NOT NULL CHECK (method IN ('tien_mat','chuyen_khoan','tru_coc')),
  receipt_code text, note text,
  reversed_payment_id bigint,
  reversed_kind text NOT NULL DEFAULT 'thu' CHECK (reversed_kind = 'thu'),
  after_reversal_id bigint,
  after_reversal_kind text NOT NULL DEFAULT 'dao' CHECK (after_reversal_kind = 'dao'),
  reason text,
  recorded_by bigint NOT NULL REFERENCES taikhoan(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_thanhtoan_loai CHECK (COALESCE(CASE kind
    WHEN 'thu' THEN receipt_code IS NOT NULL AND reversed_payment_id IS NULL
    WHEN 'dao' THEN reversed_payment_id IS NOT NULL AND fn_co_ly_do(reason) AND after_reversal_id IS NULL END, false)),
  CONSTRAINT fk_thanhtoan_dung_tong FOREIGN KEY (invoice_id, amount) REFERENCES hoadon(id, total_amount),
  CONSTRAINT fk_thanhtoan_hoa_don FOREIGN KEY (invoice_id, owner_id) REFERENCES hoadon(id, owner_id),
  CONSTRAINT fk_thanhtoan_day FOREIGN KEY (invoice_id, branch_id) REFERENCES hoadon(id, branch_id),
  CONSTRAINT uq_thanhtoan_id_hd_loai UNIQUE (id, invoice_id, kind),
  CONSTRAINT uq_thanhtoan_id_hd UNIQUE (id, invoice_id),
  CONSTRAINT uq_thanhtoan_id_chu UNIQUE (id, owner_id),
  CONSTRAINT uq_thanhtoan_bien_lai UNIQUE (owner_id, receipt_code),
  CONSTRAINT fk_thanhtoan_dao FOREIGN KEY (reversed_payment_id, invoice_id, reversed_kind) REFERENCES thanhtoan(id, invoice_id, kind),
  CONSTRAINT fk_thanhtoan_thu_lai FOREIGN KEY (after_reversal_id, invoice_id, after_reversal_kind) REFERENCES thanhtoan(id, invoice_id, kind)
);
CREATE UNIQUE INDEX uq_thanhtoan_thu_dau_tien ON thanhtoan (invoice_id) WHERE kind = 'thu' AND after_reversal_id IS NULL;
CREATE UNIQUE INDEX uq_thanhtoan_thu_lai ON thanhtoan (after_reversal_id) WHERE after_reversal_id IS NOT NULL;
CREATE UNIQUE INDEX uq_thanhtoan_da_dao ON thanhtoan (reversed_payment_id) WHERE kind = 'dao';
CREATE INDEX ix_thanhtoan_hoa_don ON thanhtoan (invoice_id);
CREATE INDEX ix_thanhtoan_ngay_day ON thanhtoan (owner_id, branch_id, received_on) INCLUDE (amount, kind);

CREATE TABLE datcoc (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  room_id bigint NOT NULL,
  holder_name text NOT NULL, holder_phone text,
  amount bigint NOT NULL CHECK (amount > 0),
  received_on date NOT NULL, hold_until date NOT NULL,
  status text NOT NULL DEFAULT 'dang_giu' CHECK (status IN ('dang_giu','da_chuyen','huy')),
  converted_contract_id bigint, cancel_reason text,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_datcoc_han CHECK (hold_until >= received_on),
  CONSTRAINT ck_datcoc_chuyen CHECK ((status = 'da_chuyen') = (converted_contract_id IS NOT NULL)),
  CONSTRAINT ck_datcoc_huy CHECK (status <> 'huy' OR fn_co_ly_do(cancel_reason)),
  CONSTRAINT fk_datcoc_hop_dong FOREIGN KEY (converted_contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT fk_datcoc_phong FOREIGN KEY (room_id, owner_id) REFERENCES phong(id, owner_id),
  CONSTRAINT uq_datcoc_id_chu UNIQUE (id, owner_id)
);
CREATE INDEX ix_datcoc_phong ON datcoc (room_id) WHERE status = 'dang_giu';

CREATE TABLE quyettoan_coc (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  contract_id bigint NOT NULL UNIQUE,
  settled_on date NOT NULL,
  deposit_received bigint NOT NULL CHECK (deposit_received >= 0),
  deduction_total bigint NOT NULL CHECK (deduction_total >= 0),
  offset_total bigint NOT NULL CHECK (offset_total >= 0),
  refund_amount bigint NOT NULL, shortfall_amount bigint NOT NULL,
  status text NOT NULL DEFAULT 'cho_hoan' CHECK (status IN ('cho_hoan','hoan_tat')),
  completed_at timestamptz, note text,
  created_by bigint REFERENCES taikhoan(id),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_qtc_cong_thuc CHECK (refund_amount = GREATEST(deposit_received - deduction_total - offset_total, 0)
    AND shortfall_amount = GREATEST(deduction_total + offset_total - deposit_received, 0)),
  CONSTRAINT fk_qtc_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT uq_qtc_id_hd UNIQUE (id, contract_id)
);

CREATE TABLE giaodich_coc (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  contract_id bigint NOT NULL, settlement_id bigint, hold_id bigint, invoice_id bigint, payment_id bigint,
  txn_type text NOT NULL CHECK (txn_type IN ('nhan_coc','hoan_coc','khau_tru','bu_no','thu_bo_sung','dao')),
  amount bigint NOT NULL CHECK (amount > 0),
  txn_date date NOT NULL, reason text, reversed_txn_id bigint, note text,
  recorded_by bigint NOT NULL REFERENCES taikhoan(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_gdc_khau_tru_co_ly_do CHECK (txn_type <> 'khau_tru' OR fn_co_ly_do(reason)),
  CONSTRAINT ck_gdc_bu_no CHECK (txn_type NOT IN ('bu_no','thu_bo_sung') OR (invoice_id IS NOT NULL AND payment_id IS NOT NULL)),
  CONSTRAINT ck_gdc_dao CHECK ((txn_type = 'dao') = (reversed_txn_id IS NOT NULL) AND (txn_type <> 'dao' OR fn_co_ly_do(reason))),
  CONSTRAINT fk_gdc_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT fk_gdc_quyet_toan FOREIGN KEY (settlement_id, contract_id) REFERENCES quyettoan_coc(id, contract_id),
  CONSTRAINT fk_gdc_dat_coc FOREIGN KEY (hold_id, owner_id) REFERENCES datcoc(id, owner_id),
  CONSTRAINT fk_gdc_hoa_don FOREIGN KEY (invoice_id, contract_id) REFERENCES hoadon(id, contract_id),
  CONSTRAINT fk_gdc_khoan_thu FOREIGN KEY (payment_id, invoice_id) REFERENCES thanhtoan(id, invoice_id),
  CONSTRAINT uq_gdc_id_hd_tien UNIQUE (id, contract_id, amount),
  CONSTRAINT fk_gdc_dao FOREIGN KEY (reversed_txn_id, contract_id, amount) REFERENCES giaodich_coc(id, contract_id, amount)
);
CREATE UNIQUE INDEX uq_gdc_da_dao ON giaodich_coc (reversed_txn_id) WHERE txn_type = 'dao';
CREATE INDEX ix_gdc_hop_dong ON giaodich_coc (contract_id, txn_date);
CREATE INDEX ix_gdc_ngay ON giaodich_coc (owner_id, txn_date);

CREATE TABLE chiphi (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  branch_id bigint, room_id bigint,
  category text NOT NULL CHECK (category IN ('sua_chua','bao_tri','dien_nuoc_chung','khac')),
  label text,
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 1000),
  amount bigint NOT NULL CHECK (amount > 0),
  spent_on date NOT NULL, performer text, reference_no text,
  file_id bigint,
  file_purpose text NOT NULL DEFAULT 'chung_tu_chi' CHECK (file_purpose = 'chung_tu_chi'),
  cancelled_at timestamptz, cancelled_by bigint REFERENCES taikhoan(id), cancel_reason text,
  recorded_by bigint NOT NULL REFERENCES taikhoan(id),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_chiphi_huy CHECK ((cancelled_at IS NULL AND cancel_reason IS NULL) OR (cancelled_at IS NOT NULL AND fn_co_ly_do(cancel_reason))),
  CONSTRAINT ck_chiphi_phong CHECK (room_id IS NULL OR branch_id IS NOT NULL),
  CONSTRAINT fk_chiphi_day FOREIGN KEY (branch_id, owner_id) REFERENCES daytro(id, owner_id),
  CONSTRAINT fk_chiphi_phong FOREIGN KEY (room_id, branch_id) REFERENCES phong(id, branch_id),
  CONSTRAINT fk_chiphi_tep FOREIGN KEY (file_id, owner_id, file_purpose) REFERENCES tep_dinhkem(id, owner_id, purpose)
);
CREATE UNIQUE INDEX uq_chiphi_tham_chieu ON chiphi (owner_id, reference_no) WHERE reference_no IS NOT NULL AND cancelled_at IS NULL;
CREATE INDEX ix_chiphi_ngay_day ON chiphi (owner_id, branch_id, spent_on) INCLUDE (amount) WHERE cancelled_at IS NULL;

-- ===== M4 =====
CREATE TABLE anh_phong (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  room_id bigint NOT NULL, file_id bigint NOT NULL UNIQUE,
  file_purpose text NOT NULL DEFAULT 'anh_phong' CHECK (file_purpose = 'anh_phong'),
  slot_no smallint NOT NULL CONSTRAINT ck_anh_phong_o CHECK (slot_no BETWEEN 1 AND 10),
  caption text CHECK (char_length(caption) <= 200),
  archived_at timestamptz,
  created_by bigint NOT NULL REFERENCES taikhoan(id),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_anh_phong_phong FOREIGN KEY (room_id, owner_id) REFERENCES phong(id, owner_id),
  CONSTRAINT fk_anh_phong_tep FOREIGN KEY (file_id, owner_id, file_purpose) REFERENCES tep_dinhkem(id, owner_id, purpose)
);
CREATE UNIQUE INDEX uq_anh_phong_o_dang_dung ON anh_phong (room_id, slot_no) WHERE archived_at IS NULL;

CREATE TABLE taisan_phong (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  room_id bigint NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  quantity integer NOT NULL CHECK (quantity >= 1),
  condition_note text, condition_noted_at timestamptz,
  condition_noted_by bigint REFERENCES taikhoan(id),
  discontinued_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_taisan_phong FOREIGN KEY (room_id, owner_id) REFERENCES phong(id, owner_id),
  CONSTRAINT uq_taisan_id_chu UNIQUE (id, owner_id)
);
CREATE UNIQUE INDEX uq_taisan_ten_dang_dung ON taisan_phong (room_id, lower(name)) WHERE discontinued_at IS NULL;

CREATE TABLE bienban_bangiao (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  contract_id bigint NOT NULL, room_id bigint NOT NULL,
  kind text NOT NULL CHECK (kind IN ('nhan_phong','tra_phong')),
  handover_date date NOT NULL, general_note text,
  status text NOT NULL DEFAULT 'nhap' CHECK (status IN ('nhap','da_xac_nhan')),
  confirmed_at timestamptz, confirmed_by bigint REFERENCES taikhoan(id),
  recorded_by bigint NOT NULL REFERENCES taikhoan(id),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_bienban_xac_nhan CHECK ((status = 'da_xac_nhan') = (confirmed_at IS NOT NULL)),
  CONSTRAINT fk_bienban_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT fk_bienban_phong_hd FOREIGN KEY (contract_id, room_id) REFERENCES hopdong(id, room_id),
  CONSTRAINT uq_bienban_moi_loai UNIQUE (contract_id, kind),
  CONSTRAINT uq_bienban_id_chu UNIQUE (id, owner_id)
);

CREATE TABLE chitiet_bangiao (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  record_id bigint NOT NULL, line_no smallint NOT NULL CHECK (line_no >= 1),
  asset_id bigint, asset_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity >= 0),
  condition_text text NOT NULL,
  CONSTRAINT fk_ct_bg_bien_ban FOREIGN KEY (record_id, owner_id) REFERENCES bienban_bangiao(id, owner_id),
  CONSTRAINT fk_ct_bg_tai_san FOREIGN KEY (asset_id, owner_id) REFERENCES taisan_phong(id, owner_id),
  CONSTRAINT uq_ct_bg_dong UNIQUE (record_id, line_no)
);
CREATE INDEX ix_ct_bg_tai_san ON chitiet_bangiao (asset_id) WHERE asset_id IS NOT NULL;

CREATE TABLE yeucau (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  code text NOT NULL CHECK (char_length(code) BETWEEN 3 AND 30),
  kind text NOT NULL CHECK (kind IN ('su_co','gop_y')),
  branch_id bigint NOT NULL, room_id bigint NOT NULL, contract_id bigint NOT NULL,
  link_id bigint NOT NULL, tenant_id bigint NOT NULL, sender_account_id bigint NOT NULL,
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 2000),
  file_id bigint,
  file_purpose text NOT NULL DEFAULT 'anh_yeu_cau' CHECK (file_purpose = 'anh_yeu_cau'),
  status text NOT NULL DEFAULT 'cho' CHECK (status IN ('cho','dang_xu_ly','hoan_tat','da_huy')),
  assignee_name text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz, completed_at timestamptz, cancelled_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_yeucau_vong_doi CHECK (COALESCE(CASE status
    WHEN 'cho' THEN accepted_at IS NULL AND completed_at IS NULL AND cancelled_at IS NULL
    WHEN 'dang_xu_ly' THEN accepted_at IS NOT NULL AND completed_at IS NULL AND cancelled_at IS NULL
    WHEN 'hoan_tat' THEN accepted_at IS NOT NULL AND completed_at IS NOT NULL AND cancelled_at IS NULL
    WHEN 'da_huy' THEN cancelled_at IS NOT NULL AND accepted_at IS NULL END, false)),
  CONSTRAINT fk_yeucau_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT fk_yeucau_lien_ket FOREIGN KEY (link_id, owner_id, tenant_id, sender_account_id) REFERENCES lienket_taikhoan(id, owner_id, tenant_id, account_id),
  CONSTRAINT fk_yeucau_phong_day FOREIGN KEY (room_id, branch_id) REFERENCES phong(id, branch_id),
  CONSTRAINT fk_yeucau_phong_hd FOREIGN KEY (contract_id, room_id) REFERENCES hopdong(id, room_id),
  CONSTRAINT fk_yeucau_tep FOREIGN KEY (file_id, owner_id, file_purpose) REFERENCES tep_dinhkem(id, owner_id, purpose),
  CONSTRAINT uq_yeucau_ma UNIQUE (owner_id, code),
  CONSTRAINT uq_yeucau_id_chu UNIQUE (id, owner_id)
);
CREATE INDEX ix_yeucau_cho_xu_ly ON yeucau (owner_id) WHERE status = 'cho';
CREATE INDEX ix_yeucau_chu_trang_thai ON yeucau (owner_id, status, submitted_at DESC);
CREATE INDEX ix_yeucau_nguoi_gui ON yeucau (sender_account_id, submitted_at DESC);
CREATE INDEX ix_yeucau_phong ON yeucau (room_id);

CREATE TABLE phanhoi_yeucau (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  request_id bigint NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  assignee_name text,
  responded_by bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_phanhoi_chu_tro FOREIGN KEY (owner_id, responded_by) REFERENCES chutro(id, account_id),
  CONSTRAINT fk_phanhoi_yeu_cau FOREIGN KEY (request_id, owner_id) REFERENCES yeucau(id, owner_id),
  CONSTRAINT uq_phanhoi_id_yc UNIQUE (id, request_id)
);
CREATE INDEX ix_phanhoi_yeu_cau ON phanhoi_yeucau (request_id, created_at);

CREATE TABLE lichsu_yeucau (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  request_id bigint NOT NULL,
  from_status text CHECK (from_status IN ('cho','dang_xu_ly','hoan_tat')),
  to_status text NOT NULL CHECK (to_status IN ('cho','dang_xu_ly','hoan_tat','da_huy')),
  changed_by bigint NOT NULL REFERENCES taikhoan(id),
  changed_at timestamptz NOT NULL DEFAULT now(),
  response_id bigint, reason text,
  CONSTRAINT ck_ls_yc_chuyen_hop_le CHECK (COALESCE(
    (from_status IS NULL AND to_status = 'cho') OR
    (from_status = 'cho' AND to_status IN ('dang_xu_ly','hoan_tat') AND response_id IS NOT NULL) OR
    (from_status = 'cho' AND to_status = 'da_huy') OR
    (from_status = 'dang_xu_ly' AND to_status = 'hoan_tat' AND response_id IS NOT NULL) OR
    (from_status = 'hoan_tat' AND to_status = 'dang_xu_ly' AND fn_co_ly_do(reason)), false)),
  CONSTRAINT fk_ls_yc_yeu_cau FOREIGN KEY (request_id, owner_id) REFERENCES yeucau(id, owner_id),
  CONSTRAINT fk_ls_yc_phan_hoi FOREIGN KEY (response_id, request_id) REFERENCES phanhoi_yeucau(id, request_id)
);
CREATE INDEX ix_ls_yc_yeu_cau ON lichsu_yeucau (request_id, changed_at);

CREATE TABLE thongbao (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  kind text NOT NULL CHECK (kind IN ('thu_cong','hoa_don_moi','nhac_hoa_don','nhac_hop_dong','yeu_cau')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 150),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  audience_type text NOT NULL CHECK (audience_type IN ('tai_khoan','phong','day','tat_ca','tu_dong')),
  audience_account_id bigint REFERENCES taikhoan(id),
  audience_room_id bigint, audience_branch_id bigint,
  invoice_id bigint, contract_id bigint, request_id bigint,
  dedupe_key text,
  unreachable_count smallint NOT NULL DEFAULT 0,
  created_by bigint REFERENCES taikhoan(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_thongbao_pham_vi CHECK (CASE audience_type
    WHEN 'tai_khoan' THEN audience_account_id IS NOT NULL AND audience_room_id IS NULL AND audience_branch_id IS NULL
    WHEN 'phong' THEN audience_room_id IS NOT NULL AND audience_account_id IS NULL AND audience_branch_id IS NULL
    WHEN 'day' THEN audience_branch_id IS NOT NULL AND audience_account_id IS NULL AND audience_room_id IS NULL
    ELSE audience_account_id IS NULL AND audience_room_id IS NULL AND audience_branch_id IS NULL END),
  CONSTRAINT ck_thongbao_nguon CHECK ((kind = 'thu_cong') = (audience_type <> 'tu_dong') AND (kind = 'thu_cong' OR dedupe_key IS NOT NULL)),
  CONSTRAINT ck_thongbao_lien_ket CHECK (COALESCE(CASE kind
    WHEN 'hoa_don_moi' THEN invoice_id IS NOT NULL WHEN 'nhac_hoa_don' THEN invoice_id IS NOT NULL
    WHEN 'nhac_hop_dong' THEN contract_id IS NOT NULL WHEN 'yeu_cau' THEN request_id IS NOT NULL
    ELSE true END, false)),
  CONSTRAINT fk_thongbao_day FOREIGN KEY (audience_branch_id, owner_id) REFERENCES daytro(id, owner_id),
  CONSTRAINT fk_thongbao_hoa_don FOREIGN KEY (invoice_id, owner_id) REFERENCES hoadon(id, owner_id),
  CONSTRAINT fk_thongbao_hop_dong FOREIGN KEY (contract_id, owner_id) REFERENCES hopdong(id, owner_id),
  CONSTRAINT fk_thongbao_phong FOREIGN KEY (audience_room_id, owner_id) REFERENCES phong(id, owner_id),
  CONSTRAINT fk_thongbao_yeu_cau FOREIGN KEY (request_id, owner_id) REFERENCES yeucau(id, owner_id),
  CONSTRAINT uq_thongbao_id_chu UNIQUE (id, owner_id)
);
CREATE UNIQUE INDEX uq_thongbao_khoa_chong_trung ON thongbao (owner_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX ix_thongbao_chu_thoi_gian ON thongbao (owner_id, created_at DESC);

CREATE TABLE nguoinhan_thongbao (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  notification_id bigint NOT NULL,
  recipient_account_id bigint NOT NULL REFERENCES taikhoan(id),
  delivered_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT ck_nn_doc CHECK (read_at IS NULL OR read_at >= delivered_at),
  CONSTRAINT fk_nn_thong_bao FOREIGN KEY (notification_id, owner_id) REFERENCES thongbao(id, owner_id),
  CONSTRAINT uq_nn_moi_nguoi UNIQUE (notification_id, recipient_account_id),
  CONSTRAINT uq_nn_id_chu UNIQUE (id, owner_id)
);
CREATE INDEX ix_nn_chua_doc ON nguoinhan_thongbao (recipient_account_id) WHERE read_at IS NULL;
CREATE INDEX ix_nn_hop_thu ON nguoinhan_thongbao (recipient_account_id, delivered_at DESC);

CREATE TABLE hangdoi_email (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  recipient_row_id bigint NOT NULL UNIQUE,
  to_address text NOT NULL CHECK (to_address ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status text NOT NULL DEFAULT 'cho_gui' CHECK (status IN ('cho_gui','da_gui','that_bai')),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  next_attempt_at timestamptz, last_error text, sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_email_vong_doi CHECK (COALESCE(CASE status
    WHEN 'cho_gui' THEN next_attempt_at IS NOT NULL AND sent_at IS NULL
    WHEN 'da_gui' THEN sent_at IS NOT NULL AND next_attempt_at IS NULL
    WHEN 'that_bai' THEN attempts >= 1 AND last_error IS NOT NULL AND next_attempt_at IS NULL END, false)),
  CONSTRAINT fk_email_nguoi_nhan FOREIGN KEY (recipient_row_id, owner_id) REFERENCES nguoinhan_thongbao(id, owner_id)
);
CREATE INDEX ix_email_den_han ON hangdoi_email (next_attempt_at) WHERE status = 'cho_gui';
CREATE INDEX ix_email_that_bai ON hangdoi_email (owner_id, created_at DESC) WHERE status = 'that_bai';

CREATE TABLE khoa_chongtrung (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id bigint NOT NULL REFERENCES chutro(id),
  operation text NOT NULL, idem_key uuid NOT NULL,
  request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
  status text NOT NULL DEFAULT 'dang_xu_ly' CHECK (status IN ('dang_xu_ly','hoan_tat')),
  response_status smallint CHECK (response_status BETWEEN 100 AND 599),
  response_body jsonb,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_khoa_hoan_tat CHECK ((status = 'hoan_tat') = (response_status IS NOT NULL)),
  CONSTRAINT uq_khoa_chu_thao_tac UNIQUE (owner_id, operation, idem_key)
);
CREATE INDEX ix_khoa_het_han ON khoa_chongtrung (expires_at);

CREATE TABLE lichchay_nhac (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_name text NOT NULL DEFAULT 'nhac_viec_hang_ngay',
  run_date date NOT NULL,
  status text NOT NULL DEFAULT 'dang_chay' CHECK (status IN ('dang_chay','hoan_tat','loi')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  notifications_created integer NOT NULL DEFAULT 0, skipped_count integer NOT NULL DEFAULT 0,
  error_message text,
  CONSTRAINT ck_lichchay_loi CHECK (status <> 'loi' OR error_message IS NOT NULL)
);
CREATE UNIQUE INDEX uq_lichchay_hoan_tat ON lichchay_nhac (job_name, run_date) WHERE status = 'hoan_tat';

-- ===== View suy dẫn (security_invoker) =====
CREATE VIEW v_thanhtoan_hieu_luc WITH (security_invoker = true) AS
  SELECT p.* FROM thanhtoan p
  WHERE p.kind = 'thu' AND NOT EXISTS (SELECT 1 FROM thanhtoan d WHERE d.kind = 'dao' AND d.reversed_payment_id = p.id);

CREATE VIEW v_hoadon_trang_thai WITH (security_invoker = true) AS
  SELECT h.*,
    CASE WHEN h.status = 'nhap' THEN 'nhap' WHEN h.status = 'huy' THEN 'huy'
         WHEN EXISTS (SELECT 1 FROM v_thanhtoan_hieu_luc p WHERE p.invoice_id = h.id) THEN 'da_thanh_toan'
         WHEN h.due_date < ngay_hien_tai() THEN 'qua_han' ELSE 'chua_thanh_toan' END AS display_status,
    CASE WHEN h.status = 'phat_hanh' AND h.due_date < ngay_hien_tai()
          AND NOT EXISTS (SELECT 1 FROM v_thanhtoan_hieu_luc p WHERE p.invoice_id = h.id)
         THEN ngay_hien_tai() - h.due_date ELSE 0 END AS days_overdue
  FROM hoadon h;

CREATE VIEW v_hopdong_trang_thai WITH (security_invoker = true) AS
  SELECT c.*,
    CASE WHEN c.cancelled_at IS NOT NULL THEN 'huy'
         WHEN c.ended_at IS NOT NULL THEN 'ket_thuc'
         WHEN c.start_date > ngay_hien_tai() THEN 'cho_hieu_luc'
         WHEN c.end_date < ngay_hien_tai() THEN 'het_han_chua_ban_giao'
         WHEN c.end_date - ngay_hien_tai() <= COALESCE((SELECT max(x) FROM cauhinh_chutro k, unnest(k.contract_reminder_days) x WHERE k.owner_id = c.owner_id), 7)
         THEN 'sap_het_han' ELSE 'hieu_luc' END AS display_status,
    (c.end_date - ngay_hien_tai()) AS days_to_expiry
  FROM hopdong c;

CREATE VIEW v_phong_trang_thai WITH (security_invoker = true) AS
  SELECT p.*,
    CASE WHEN p.archived_at IS NOT NULL THEN 'luu_tru'
         WHEN p.under_maintenance THEN 'bao_tri'
         WHEN EXISTS (SELECT 1 FROM hopdong c WHERE c.room_id = p.id AND c.cancelled_at IS NULL AND c.ended_at IS NULL AND c.start_date <= ngay_hien_tai() AND c.stay_range @> ngay_hien_tai()) THEN 'dang_thue'
         WHEN EXISTS (SELECT 1 FROM datcoc d WHERE d.room_id = p.id AND d.status = 'dang_giu' AND d.hold_until >= ngay_hien_tai()) THEN 'da_dat_coc'
         ELSE 'trong' END AS display_status,
    (SELECT count(DISTINCT m.tenant_id) FROM thanhvien_hopdong m JOIN hopdong c ON c.id = m.contract_id
      WHERE c.room_id = p.id AND c.cancelled_at IS NULL AND c.ended_at IS NULL AND m.stay_range @> ngay_hien_tai() AND c.stay_range @> ngay_hien_tai())::int AS occupant_count
  FROM phong p;

CREATE VIEW v_coc_hop_dong WITH (security_invoker = true) AS
  WITH g AS (SELECT * FROM giaodich_coc t WHERE t.txn_type <> 'dao' AND NOT EXISTS (SELECT 1 FROM giaodich_coc d WHERE d.txn_type = 'dao' AND d.reversed_txn_id = t.id))
  SELECT c.id AS contract_id, c.owner_id,
    COALESCE(sum(g.amount) FILTER (WHERE g.txn_type = 'nhan_coc'), 0)::bigint AS deposit_received,
    COALESCE(sum(g.amount) FILTER (WHERE g.txn_type = 'khau_tru'), 0)::bigint AS deposit_deducted,
    COALESCE(sum(g.amount) FILTER (WHERE g.txn_type = 'bu_no'), 0)::bigint AS deposit_offset,
    COALESCE(sum(g.amount) FILTER (WHERE g.txn_type = 'hoan_coc'), 0)::bigint AS deposit_refunded,
    (COALESCE(sum(g.amount) FILTER (WHERE g.txn_type = 'nhan_coc'), 0)
     - COALESCE(sum(g.amount) FILTER (WHERE g.txn_type IN ('khau_tru','bu_no','hoan_coc')), 0))::bigint AS balance
  FROM hopdong c LEFT JOIN g ON g.contract_id = c.id GROUP BY c.id, c.owner_id;

CREATE VIEW v_thu_chi_ngay WITH (security_invoker = true) AS
  SELECT owner_id, branch_id, day, sum(thu)::bigint AS thuc_thu, sum(chi)::bigint AS thuc_chi, (sum(thu) - sum(chi))::bigint AS chenh_lech
  FROM (SELECT owner_id, branch_id, received_on AS day, amount AS thu, 0::bigint AS chi FROM v_thanhtoan_hieu_luc
        UNION ALL
        SELECT owner_id, branch_id, spent_on, 0::bigint, amount FROM chiphi WHERE cancelled_at IS NULL) x
  GROUP BY owner_id, branch_id, day;

CREATE VIEW v_hoadon_thay_the WITH (security_invoker = true) AS
  SELECT n.owner_id, o.id AS old_invoice_id, o.code AS old_code, n.id AS new_invoice_id, n.code AS new_code, o.cancel_reason, o.cancelled_at
  FROM hoadon n JOIN hoadon o ON o.id = n.replaces_invoice_id;

CREATE VIEW v_chua_doc WITH (security_invoker = true) AS
  SELECT recipient_account_id AS account_id, count(*)::int AS unread_count FROM nguoinhan_thongbao WHERE read_at IS NULL GROUP BY recipient_account_id;

CREATE VIEW v_tep_mo_coi WITH (security_invoker = true) AS
  SELECT t.* FROM tep_dinhkem t
  WHERE NOT EXISTS (SELECT 1 FROM anh_phong a WHERE a.file_id = t.id)
    AND NOT EXISTS (SELECT 1 FROM nguoithue n WHERE n.portrait_file_id = t.id OR n.id_file_id = t.id)
    AND NOT EXISTS (SELECT 1 FROM yeucau y WHERE y.file_id = t.id)
    AND NOT EXISTS (SELECT 1 FROM chiphi c WHERE c.file_id = t.id);

-- ===== Trigger =====
-- Giữ version (21 bảng)
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['anh_phong','banggia_dichvu','bienban_bangiao','cauhinh_chutro','chiphi','chiso_diennuoc','chutro','datcoc','daytro','dichvu','hoadon','hopdong','lienket_taikhoan','nguoithue','phong','quyettoan_coc','taikhoan','taisan_phong','thanhvien_hopdong','tienich_day','yeucau']
  LOOP EXECUTE format('CREATE TRIGGER tg_%s_version BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION fn_giu_version()', t, t); END LOOP;
  -- Bản ghi chỉ thêm (8 bảng)
  FOREACH t IN ARRAY ARRAY['dieukhoan_dichvu','dieukhoan_hopdong','giaodich_coc','lichsu_hopdong','lichsu_yeucau','nhatky','phanhoi_yeucau','thanhtoan']
  LOOP EXECUTE format('CREATE TRIGGER tg_%s_chi_them BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION fn_chi_them()', t, t); END LOOP;
END $$;

-- Hóa đơn bất biến
CREATE FUNCTION fn_hoadon_bat_bien() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'huy' THEN RAISE EXCEPTION 'Hóa đơn đã hủy bị đóng băng' USING ERRCODE = 'P0403'; END IF;
  IF OLD.status = 'phat_hanh' THEN
    IF NEW.status NOT IN ('phat_hanh','huy') THEN RAISE EXCEPTION 'Hóa đơn đã phát hành không quay về nháp' USING ERRCODE = 'P0403'; END IF;
    IF NEW.status = 'phat_hanh' AND (NEW.total_amount, NEW.due_date, NEW.stay_from, NEW.stay_to, NEW.contract_id, NEW.period_id, NEW.code)
        IS DISTINCT FROM (OLD.total_amount, OLD.due_date, OLD.stay_from, OLD.stay_to, OLD.contract_id, OLD.period_id, OLD.code)
      THEN RAISE EXCEPTION 'Hóa đơn đã phát hành chỉ được hủy' USING ERRCODE = 'P0403'; END IF;
    IF NEW.status = 'huy' AND EXISTS (SELECT 1 FROM v_thanhtoan_hieu_luc p WHERE p.invoice_id = OLD.id)
      THEN RAISE EXCEPTION 'Hóa đơn còn khoản thu hiệu lực, phải đảo thu trước' USING ERRCODE = 'P0422'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_hoadon_bat_bien BEFORE UPDATE ON hoadon FOR EACH ROW EXECUTE FUNCTION fn_hoadon_bat_bien();

-- Khoảng ở: phần tính tiền nằm trong giao của kỳ và thời gian lưu trú
CREATE FUNCTION fn_hoadon_khoang_o() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r daterange; w daterange;
BEGIN
  SELECT stay_range INTO r FROM hopdong WHERE id = NEW.contract_id;
  w := daterange(NEW.stay_from, NEW.stay_to, '[)');
  IF NOT (r @> w) OR NOT (daterange(NEW.period_start, NEW.period_end, '[)') @> w) THEN
    RAISE EXCEPTION 'Khoảng tính tiền phải nằm trong kỳ và thời gian lưu trú của hợp đồng' USING ERRCODE = 'P0422';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_hoadon_khoang_o BEFORE INSERT OR UPDATE OF stay_from, stay_to, contract_id ON hoadon FOR EACH ROW EXECUTE FUNCTION fn_hoadon_khoang_o();

-- Dòng hóa đơn: chỉ sửa khi nháp; điện/nước dùng chỉ số đã chốt đúng hợp đồng/kỳ/dịch vụ
CREATE FUNCTION fn_ct_hoa_don_hop_le() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE st text; inv bigint; h hoadon; rd chiso_diennuoc; sv dichvu;
BEGIN
  inv := CASE WHEN TG_OP = 'DELETE' THEN OLD.invoice_id ELSE NEW.invoice_id END;
  SELECT * INTO h FROM hoadon WHERE id = inv;
  IF h.status <> 'nhap' THEN RAISE EXCEPTION 'Chỉ sửa dòng của hóa đơn nháp' USING ERRCODE = 'P0403'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW.service_id IS NOT NULL THEN
    SELECT * INTO sv FROM dichvu WHERE id = NEW.service_id;
    IF (NEW.line_type = 'dien' AND sv.service_type <> 'dien') OR (NEW.line_type = 'nuoc' AND sv.service_type <> 'nuoc')
       OR (NEW.line_type = 'dich_vu_phong' AND sv.billing_method <> 'theo_phong') OR (NEW.line_type = 'dich_vu_nguoi' AND sv.billing_method <> 'theo_nguoi')
    THEN RAISE EXCEPTION 'Dịch vụ không khớp loại dòng' USING ERRCODE = 'P0422'; END IF;
  END IF;
  IF NEW.reading_id IS NOT NULL THEN
    SELECT * INTO rd FROM chiso_diennuoc WHERE id = NEW.reading_id;
    IF rd.status <> 'da_chot' OR rd.contract_id <> h.contract_id OR rd.period_id <> h.period_id OR rd.service_id IS DISTINCT FROM NEW.service_id
    THEN RAISE EXCEPTION 'Chỉ số phải đã chốt và đúng hợp đồng, kỳ, dịch vụ' USING ERRCODE = 'P0422'; END IF;
    IF NEW.quantity <> (SELECT COALESCE(sum(usage_qty), 0) FROM chiso_diennuoc WHERE contract_id = rd.contract_id AND period_id = rd.period_id AND service_id = rd.service_id AND status = 'da_chot')
    THEN RAISE EXCEPTION 'Số lượng phải bằng tổng các đoạn đo đã chốt' USING ERRCODE = 'P0422'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_ct_hoa_don_hop_le BEFORE INSERT OR UPDATE OR DELETE ON chitiet_hoadon FOR EACH ROW EXECUTE FUNCTION fn_ct_hoa_don_hop_le();

-- Chỉ số đã nằm trong hóa đơn còn hiệu lực thì không sửa
CREATE FUNCTION fn_chiso_da_dung() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM chitiet_hoadon l JOIN hoadon h ON h.id = l.invoice_id WHERE l.reading_id = OLD.id AND h.status <> 'huy') THEN
    RAISE EXCEPTION 'Chỉ số đã nằm trong hóa đơn còn hiệu lực' USING ERRCODE = 'P0422'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_chiso_da_dung BEFORE UPDATE ON chiso_diennuoc FOR EACH ROW EXECUTE FUNCTION fn_chiso_da_dung();

-- Thu tiền chỉ cho hóa đơn đã phát hành
CREATE FUNCTION fn_thanhtoan_hop_le() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT status FROM hoadon WHERE id = NEW.invoice_id) <> 'phat_hanh' THEN
    RAISE EXCEPTION 'Chỉ thu hóa đơn đã phát hành và chưa hủy' USING ERRCODE = 'P0422'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_thanhtoan_hop_le BEFORE INSERT ON thanhtoan FOR EACH ROW EXECUTE FUNCTION fn_thanhtoan_hop_le();

-- Hợp đồng: đóng băng khi hủy; không lập trên phòng lưu trữ/bảo trì
CREATE FUNCTION fn_hopdong_quy_tac() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r phong;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'Hợp đồng đã hủy bị đóng băng' USING ERRCODE = 'P0403'; END IF;
  IF TG_OP = 'INSERT' AND NEW.cancelled_at IS NULL THEN
    SELECT * INTO r FROM phong WHERE id = NEW.room_id;
    IF r.archived_at IS NOT NULL OR r.under_maintenance THEN RAISE EXCEPTION 'Không lập hợp đồng trên phòng đã lưu trữ hoặc đang bảo trì' USING ERRCODE = 'P0422'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_hopdong_quy_tac BEFORE INSERT OR UPDATE ON hopdong FOR EACH ROW EXECUTE FUNCTION fn_hopdong_quy_tac();

-- Phòng: bảo trì/lưu trữ/sức chứa
CREATE FUNCTION fn_phong_quy_tac() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  IF (NEW.under_maintenance AND NOT OLD.under_maintenance) OR (NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM hopdong c WHERE c.room_id = NEW.id AND c.cancelled_at IS NULL AND c.ended_at IS NULL AND c.stay_range @> ngay_hien_tai()) THEN
      RAISE EXCEPTION 'Phòng đang có hợp đồng hiệu lực' USING ERRCODE = 'P0422'; END IF;
    IF NEW.archived_at IS NOT NULL AND EXISTS (SELECT 1 FROM hopdong c WHERE c.room_id = NEW.id AND c.cancelled_at IS NULL AND c.ended_at IS NULL AND upper(c.stay_range) > ngay_hien_tai()) THEN
      RAISE EXCEPTION 'Phòng còn hợp đồng chưa kết thúc' USING ERRCODE = 'P0422'; END IF;
  END IF;
  IF NEW.capacity < OLD.capacity THEN
    SELECT count(DISTINCT m.tenant_id) INTO n FROM thanhvien_hopdong m JOIN hopdong c ON c.id = m.contract_id
      WHERE c.room_id = NEW.id AND c.cancelled_at IS NULL AND c.ended_at IS NULL AND c.stay_range @> ngay_hien_tai() AND m.stay_range @> ngay_hien_tai();
    IF NEW.capacity < n THEN RAISE EXCEPTION 'Sức chứa thấp hơn số người đang ở' USING ERRCODE = 'P0422'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_phong_quy_tac BEFORE UPDATE ON phong FOR EACH ROW EXECUTE FUNCTION fn_phong_quy_tac();

CREATE FUNCTION fn_daytro_luu_tru() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL AND EXISTS (SELECT 1 FROM phong WHERE branch_id = NEW.id AND archived_at IS NULL) THEN
    RAISE EXCEPTION 'Dãy còn phòng chưa lưu trữ' USING ERRCODE = 'P0422'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_daytro_luu_tru BEFORE UPDATE ON daytro FOR EACH ROW EXECUTE FUNCTION fn_daytro_luu_tru();

CREATE FUNCTION fn_nguoithue_luu_tru() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL AND EXISTS (
    SELECT 1 FROM thanhvien_hopdong m JOIN hopdong c ON c.id = m.contract_id
    WHERE m.tenant_id = NEW.id AND c.cancelled_at IS NULL AND c.ended_at IS NULL AND (m.left_on IS NULL OR m.left_on > ngay_hien_tai()) AND upper(c.stay_range) > ngay_hien_tai()) THEN
    RAISE EXCEPTION 'Người thuê còn trong hợp đồng đang hoạt động' USING ERRCODE = 'P0422'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_nguoithue_luu_tru BEFORE UPDATE ON nguoithue FOR EACH ROW EXECUTE FUNCTION fn_nguoithue_luu_tru();

-- Biên bản đã xác nhận bất biến; dòng chỉ sửa khi biên bản còn nháp
CREATE FUNCTION fn_bienban_bat_bien() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'da_xac_nhan' THEN RAISE EXCEPTION 'Biên bản đã xác nhận không sửa, không xóa' USING ERRCODE = 'P0403'; END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER tg_bienban_bat_bien BEFORE UPDATE OR DELETE ON bienban_bangiao FOR EACH ROW EXECUTE FUNCTION fn_bienban_bat_bien();
CREATE FUNCTION fn_ct_bangiao_chi_khi_nhap() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE rid bigint;
BEGIN
  rid := CASE WHEN TG_OP = 'DELETE' THEN OLD.record_id ELSE NEW.record_id END;
  IF (SELECT status FROM bienban_bangiao WHERE id = rid) <> 'nhap' THEN RAISE EXCEPTION 'Biên bản đã xác nhận' USING ERRCODE = 'P0403'; END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER tg_ct_bangiao_chi_khi_nhap BEFORE INSERT OR UPDATE OR DELETE ON chitiet_bangiao FOR EACH ROW EXECUTE FUNCTION fn_ct_bangiao_chi_khi_nhap();

-- Yêu cầu: bảng chuyển trạng thái, nội dung gốc chỉ đọc
CREATE FUNCTION fn_yeucau_chuyen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.description, NEW.kind, NEW.room_id, NEW.contract_id, NEW.sender_account_id, NEW.code, NEW.file_id) IS DISTINCT FROM (OLD.description, OLD.kind, OLD.room_id, OLD.contract_id, OLD.sender_account_id, OLD.code, OLD.file_id)
    THEN RAISE EXCEPTION 'Nội dung yêu cầu chỉ đọc' USING ERRCODE = 'P0403'; END IF;
  IF OLD.status = 'da_huy' THEN RAISE EXCEPTION 'Yêu cầu đã hủy bị đóng băng' USING ERRCODE = 'P0403'; END IF;
  IF NEW.status <> OLD.status AND NOT ((OLD.status, NEW.status) IN (('cho','dang_xu_ly'),('cho','hoan_tat'),('cho','da_huy'),('dang_xu_ly','hoan_tat'),('hoan_tat','dang_xu_ly')))
    THEN RAISE EXCEPTION 'Chuyển trạng thái % -> % không hợp lệ', OLD.status, NEW.status USING ERRCODE = 'P0422'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_yeucau_chuyen BEFORE UPDATE ON yeucau FOR EACH ROW EXECUTE FUNCTION fn_yeucau_chuyen();

-- Người nhận thông báo phải thuộc phạm vi chủ
CREATE FUNCTION fn_nguoinhan_pham_vi() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (EXISTS (SELECT 1 FROM chutro WHERE id = NEW.owner_id AND account_id = NEW.recipient_account_id)
       OR EXISTS (SELECT 1 FROM lienket_taikhoan WHERE owner_id = NEW.owner_id AND account_id = NEW.recipient_account_id AND status = 'da_xac_nhan')) THEN
    RAISE EXCEPTION 'Người nhận ngoài phạm vi của chủ' USING ERRCODE = 'P0422'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tg_nguoinhan_pham_vi BEFORE INSERT ON nguoinhan_thongbao FOR EACH ROW EXECUTE FUNCTION fn_nguoinhan_pham_vi();

-- ===== Trigger ràng buộc hoãn đến COMMIT =====
CREATE FUNCTION fn_kiem_tong_hoa_don() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE inv bigint; h hoadon; s bigint; n int;
BEGIN
  IF TG_TABLE_NAME = 'hoadon' THEN inv := COALESCE(NEW.id, OLD.id); ELSE inv := COALESCE(NEW.invoice_id, OLD.invoice_id); END IF;
  SELECT * INTO h FROM hoadon WHERE id = inv;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT COALESCE(sum(amount), 0), count(*) INTO s, n FROM chitiet_hoadon WHERE invoice_id = inv;
  IF h.total_amount <> s THEN RAISE EXCEPTION 'Tổng hóa đơn % khác tổng các dòng %', h.total_amount, s USING ERRCODE = 'P0422'; END IF;
  IF h.status = 'phat_hanh' AND n = 0 THEN RAISE EXCEPTION 'Hóa đơn phát hành phải có dòng' USING ERRCODE = 'P0422'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ct_hoadon_tong AFTER INSERT OR UPDATE ON hoadon DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_kiem_tong_hoa_don();
CREATE CONSTRAINT TRIGGER ct_chitiet_hoadon_tong AFTER INSERT OR UPDATE OR DELETE ON chitiet_hoadon DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_kiem_tong_hoa_don();

CREATE FUNCTION fn_kiem_dieu_khoan_dau() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM hopdong WHERE id = NEW.id AND cancelled_at IS NULL) AND NOT EXISTS (SELECT 1 FROM dieukhoan_hopdong WHERE contract_id = NEW.id AND version_no = 1) THEN
    RAISE EXCEPTION 'Hợp đồng phải có điều khoản phiên bản 1' USING ERRCODE = 'P0422'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ct_hopdong_dieu_khoan AFTER INSERT ON hopdong DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_kiem_dieu_khoan_dau();

-- Đại diện mọi ngày ở + sức chứa (kiểm khi COMMIT)
CREATE FUNCTION fn_kiem_thanh_vien() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cid bigint; c hopdong; cap int; d date; n int; reps int;
BEGIN
  IF TG_TABLE_NAME = 'hopdong' THEN cid := COALESCE(NEW.id, OLD.id); ELSE cid := COALESCE(NEW.contract_id, OLD.contract_id); END IF;
  SELECT * INTO c FROM hopdong WHERE id = cid;
  IF NOT FOUND OR c.cancelled_at IS NOT NULL THEN RETURN NULL; END IF;
  SELECT capacity INTO cap FROM phong WHERE id = c.room_id;
  -- mốc đổi: mọi joined_on/left_on trong khoảng ở
  FOR d IN SELECT DISTINCT x FROM (SELECT joined_on AS x FROM thanhvien_hopdong WHERE contract_id = cid UNION SELECT left_on FROM thanhvien_hopdong WHERE contract_id = cid UNION SELECT lower(c.stay_range)) q
           WHERE x IS NOT NULL AND c.stay_range @> x LOOP
    SELECT count(*), count(*) FILTER (WHERE is_representative) INTO n, reps FROM thanhvien_hopdong WHERE contract_id = cid AND stay_range @> d;
    IF reps <> 1 THEN RAISE EXCEPTION 'Ngày % phải có đúng một người đại diện', d USING ERRCODE = 'P0422'; END IF;
    IF n > cap THEN RAISE EXCEPTION 'Ngày % vượt sức chứa phòng (% > %)', d, n, cap USING ERRCODE = 'P0422'; END IF;
  END LOOP;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ct_hopdong_thanh_vien AFTER INSERT ON hopdong DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_kiem_thanh_vien();
CREATE CONSTRAINT TRIGGER ct_thanhvien_hop_le AFTER INSERT OR UPDATE OR DELETE ON thanhvien_hopdong DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_kiem_thanh_vien();

CREATE FUNCTION fn_yeucau_phai_co_lich_su() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM lichsu_yeucau WHERE request_id = NEW.id AND to_status = NEW.status) THEN
    RAISE EXCEPTION 'Đổi trạng thái yêu cầu phải có dòng lịch sử' USING ERRCODE = 'P0422'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ct_yeucau_lich_su AFTER INSERT OR UPDATE OF status ON yeucau DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_yeucau_phai_co_lich_su();

COMMENT ON SCHEMA public IS 'QuanLyPhongTro - dựng lại từ tài liệu Thiết kế dữ liệu';

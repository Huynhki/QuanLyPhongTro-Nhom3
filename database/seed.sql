-- DỰNG LẠI từ tài liệu Thiết kế dữ liệu (mục 11 + ví dụ AT-02), không phải tệp gốc. Chỉ dùng cho môi trường thử.
-- Tài khoản: chutro / nguoithue / chutro2, mật khẩu Demo@1234 (argon2id). Ngày tương đối theo ngày hiện tại.
-- Không có BEGIN/COMMIT: nạp trong một giao dịch ngầm để các trigger hoãn kiểm cuối cùng.
INSERT INTO taikhoan (id, role, login_name, password_hash) OVERRIDING SYSTEM VALUE VALUES
 (1,'chu_tro','chutro','$argon2id$v=19$m=19456,t=2,p=1$hTWkKFQxOw8HgVC2SiYzjw$raJVYMTHqDbElmpvBfLtDH/S/DoY0NJKsBcdDzL3Myc'), (2,'nguoi_thue','nguoithue','$argon2id$v=19$m=19456,t=2,p=1$mO+V11b91Y5GHoAKdMxfJA$isxKY9Hia1hgVMRY4XORByRyV7TfolX3tpQRnq2IyJc'), (3,'chu_tro','chutro2','$argon2id$v=19$m=19456,t=2,p=1$KT3ApR2mZ7i4K8TE7xjkOg$+aNnxjuilH5DRc9+WH9uzLsmhmHKvHP7/l/untj1fS8');
INSERT INTO chutro (id, account_id, full_name, phone, contact_email, payment_note) OVERRIDING SYSTEM VALUE VALUES
 (1,1,'Nguyễn Minh Chủ','0901234567','chutro@example.com','Chuyển khoản: VCB 0123456789 - Nguyễn Minh Chủ'),
 (2,3,'Trần Hữu Phước','0907654321','chutro2@example.com','Tiền mặt tại nhà chủ');
INSERT INTO cauhinh_chutro (owner_id) VALUES (1),(2);
INSERT INTO daytro (id, owner_id, code, name, address, contact_name, contact_phone, is_default) OVERRIDING SYSTEM VALUE VALUES
 (1,1,'A','Dãy A - Nguyễn Văn Linh','12 Nguyễn Văn Linh, Q7, TP.HCM','Nguyễn Minh Chủ','0901234567',true),
 (2,1,'B','Dãy B - Lê Văn Việt','88 Lê Văn Việt, TP. Thủ Đức','Nguyễn Minh Chủ','0901234567',false),
 (3,2,'C1','Cơ sở Gò Vấp','5 Quang Trung, Gò Vấp, TP.HCM','Trần Hữu Phước','0907654321',true);
INSERT INTO tienich_day (owner_id, branch_id, name) VALUES (1,1,'Chỗ để xe'),(1,1,'Wifi'),(1,2,'Camera'),(2,3,'Chỗ để xe');
INSERT INTO phong (id, owner_id, branch_id, code, floor_no, room_type, area_m2, list_price, capacity, description, under_maintenance) OVERRIDING SYSTEM VALUE VALUES
 (1,1,1,'A101',1,'Phòng đơn',22.5,2800000,2,'Có ban công',false),
 (2,1,1,'A102',1,'Phòng đơn',20,2500000,2,NULL,false),
 (3,1,1,'A201',2,'Phòng đôi',28,3200000,3,'Máy lạnh',false),
 (4,1,1,'A202',2,'Phòng đơn',20,2500000,2,NULL,false),
 (5,1,1,'A301',3,'Phòng đơn',21,2600000,2,NULL,false),
 (6,1,2,'B101',1,'Phòng đơn',18,2200000,2,NULL,false),
 (7,1,2,'B102',1,'Phòng đơn',18,2200000,2,'Đang sửa thấm trần',true),
 (8,1,2,'B201',2,'Phòng đôi',25,3000000,4,NULL,false),
 (9,2,3,'C101',1,'Phòng đơn',20,2400000,2,NULL,false),
 (10,2,3,'C102',1,'Phòng đơn',20,2400000,2,NULL,false);
INSERT INTO nguoithue (id, owner_id, full_name, date_of_birth, hometown, id_type, id_number, phone, email) OVERRIDING SYSTEM VALUE VALUES
 (1,1,'Nguyễn Văn An','2000-05-12','Quảng Ngãi','cccd','079200001234','0911000001','nguoithue@example.com'),
 (2,1,'Trần Thị Bình','1999-09-03','Nghệ An','cccd','079199005678','0911000002',NULL),
 (3,1,'Lê Văn Cường','2001-01-20','Đồng Nai','cccd','079201009999','0911000003',NULL),
 (4,1,'Phạm Thu Dung','1998-11-30','Huế','cccd','079198004321','0911000004',NULL),
 (5,2,'Hoàng Minh Đức','2000-02-02','Hà Tĩnh','cccd','079200001234','0911000005',NULL);
INSERT INTO lienket_taikhoan (id, owner_id, tenant_id, account_id, status, accepted_at, confirmed_at, confirmed_by) OVERRIDING SYSTEM VALUE VALUES
 (1,1,1,2,'da_xac_nhan', now() - interval '60 days', now() - interval '59 days', 1);
INSERT INTO dichvu (id, owner_id, name, service_type, billing_method, unit) OVERRIDING SYSTEM VALUE VALUES
 (1,1,'Điện','dien','theo_chi_so','kWh'), (2,1,'Nước','nuoc','theo_chi_so','m³'),
 (3,1,'Rác và vệ sinh','khac','theo_phong','phòng/kỳ'), (4,1,'Gửi xe','khac','theo_nguoi','người/kỳ'),
 (5,2,'Điện','dien','theo_chi_so','kWh');
INSERT INTO banggia_dichvu (owner_id, branch_id, service_id, unit_price, effective_from, created_by) VALUES
 (1,1,1,4000,date_trunc('month',current_date)::date - 400,1), (1,1,2,18500,date_trunc('month',current_date)::date - 400,1),
 (1,1,3,50000,date_trunc('month',current_date)::date - 400,1), (1,1,4,100000,date_trunc('month',current_date)::date - 400,1),
 (1,2,1,3800,date_trunc('month',current_date)::date - 400,1), (1,2,2,18000,date_trunc('month',current_date)::date - 400,1),
 (2,3,5,3500,date_trunc('month',current_date)::date - 400,3);

-- Hợp đồng (m0 = đầu tháng hiện tại)
CREATE TEMP TABLE _m AS SELECT date_trunc('month', current_date)::date AS m0;
INSERT INTO hopdong (id, owner_id, code, room_id, start_date, end_date, actual_end_date, period_anchor_day, note, cancelled_at, cancelled_by, cancel_reason, ended_at, ended_by, created_by)
OVERRIDING SYSTEM VALUE
SELECT v.* FROM _m, LATERAL (VALUES
 (1::bigint,1::bigint,'HD-2026-001',1::bigint,(m0 - interval '6 months')::date,(m0 + interval '6 months')::date - 1,NULL::date,1::smallint,'Hợp đồng 12 tháng',NULL::timestamptz,NULL::bigint,NULL::text,NULL::timestamptz,NULL::bigint,1::bigint),
 (2,1,'HD-2026-002',2,(m0 - interval '3 months')::date,current_date + 5,NULL,1,'Sắp hết hạn',NULL,NULL,NULL,NULL,NULL,1),
 (3,1,'HD-2026-003',3,current_date + 10,current_date + 375,NULL,1,'Sắp vào ở',NULL,NULL,NULL,NULL,NULL,1),
 (4,1,'HD-2025-004',4,(m0 - interval '12 months')::date,(m0 - interval '1 month')::date - 1,(m0 - interval '1 month')::date - 3,1,'Đã trả phòng',NULL,NULL,NULL,((m0 - interval '1 month') - interval '3 days')::timestamptz,1,1),
 (5,1,'HD-2026-005',5,m0 + 20,(m0 + interval '8 months')::date,NULL,1,'Khách đổi ý',now() - interval '2 days',1,'Khách đổi ý không thuê nữa',NULL,NULL,1),
 (6,2,'HD2-2026-001',9,(m0 - interval '2 months')::date,(m0 + interval '10 months')::date - 1,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,3)
) v;
INSERT INTO dieukhoan_hopdong (id, owner_id, contract_id, version_no, effective_from, monthly_rent, deposit_agreed, payment_due_days, created_by)
OVERRIDING SYSTEM VALUE
SELECT t.id, h.owner_id, h.id, 1, h.start_date, t.rent, t.dep, t.due, t.cb FROM hopdong h
JOIN (VALUES (1,2800000,3000000,5,1),(2,2500000,2500000,30,1),(3,3200000,3200000,5,1),(4,2500000,2000000,5,1),(5,2600000,2600000,5,1),(6,2400000,2400000,5,3)) t(id,rent,dep,due,cb) ON t.id = h.id;
INSERT INTO dieukhoan_dichvu (owner_id, terms_id, service_id, service_name, service_type, billing_method, unit, unit_price) VALUES
 (1,1,1,'Điện','dien','theo_chi_so','kWh',4000), (1,1,2,'Nước','nuoc','theo_chi_so','m³',18500),
 (1,2,3,'Rác và vệ sinh','khac','theo_phong','phòng/kỳ',50000), (1,2,4,'Gửi xe','khac','theo_nguoi','người/kỳ',100000),
 (1,2,1,'Điện','dien','theo_chi_so','kWh',4000), (1,2,2,'Nước','nuoc','theo_chi_so','m³',18500),
 (1,3,1,'Điện','dien','theo_chi_so','kWh',4000), (1,3,2,'Nước','nuoc','theo_chi_so','m³',18500),
 (2,6,5,'Điện','dien','theo_chi_so','kWh',3500);
INSERT INTO thanhvien_hopdong (owner_id, contract_id, tenant_id, is_representative, joined_on, left_on)
SELECT h.owner_id, h.id, t.tid, true, h.start_date, h.actual_end_date FROM hopdong h JOIN (VALUES (1,1),(2,2),(3,3),(4,4),(5,4),(6,5)) t(cid,tid) ON t.cid = h.id WHERE h.cancelled_at IS NULL;
INSERT INTO lichsu_hopdong (owner_id, contract_id, event_type, actor_account_id, terms_version_no, reason)
SELECT owner_id, id, 'lap', CASE WHEN owner_id = 2 THEN 3 ELSE 1 END, 1, NULL FROM hopdong;
INSERT INTO lichsu_hopdong (owner_id, contract_id, event_type, actor_account_id, reason) VALUES (1,5,'huy',1,'Khách đổi ý không thuê nữa');
-- Kỳ thuê
INSERT INTO kythue (owner_id, contract_id, room_id, anchor_day, period_start, period_end)
SELECT h.owner_id, h.id, h.room_id, 1, (m0 + (g||' months')::interval)::date, (m0 + ((g+1)||' months')::interval)::date
FROM hopdong h, _m, (VALUES (-2),(-1),(0)) x(g)
WHERE h.id IN (1,2,6) AND (m0 + (g||' months')::interval)::date >= h.start_date - 31 AND (m0 + (g||' months')::interval)::date >= date_trunc('month', h.start_date)::date;
-- Chỉ số điện nước (đã chốt kỳ cũ, nháp kỳ hiện tại)
INSERT INTO chiso_diennuoc (owner_id, contract_id, period_id, room_id, service_id, reading_start, reading_end, read_on, status, recorded_by, finalized_at, finalized_by)
SELECT 1, k.contract_id, k.id, k.room_id, r.sid, r.s, r.e, k.period_end - 1, CASE WHEN r.e IS NULL THEN 'nhap' ELSE 'da_chot' END, 1,
       CASE WHEN r.e IS NULL THEN NULL ELSE now() END, CASE WHEN r.e IS NULL THEN NULL ELSE 1 END
FROM kythue k, _m, LATERAL (VALUES
 (1,1,(m0 - interval '2 months')::date,1000.0,1128.0),(1,2,(m0 - interval '2 months')::date,50.0,58.0),
 (1,1,(m0 - interval '1 month')::date,1128.0,1268.0),(1,2,(m0 - interval '1 month')::date,58.0,67.0),
 (1,1,m0,1268.0,NULL),(1,2,m0,67.0,NULL),
 (2,1,(m0 - interval '2 months')::date,300.0,372.0),(2,2,(m0 - interval '2 months')::date,20.0,25.0),
 (2,1,(m0 - interval '1 month')::date,372.0,450.0),(2,2,(m0 - interval '1 month')::date,25.0,31.0)
) r(cid,sid,ps,s,e) WHERE k.contract_id = r.cid AND k.period_start = r.ps;

-- Hóa đơn
INSERT INTO hoadon (id, owner_id, code, contract_id, period_id, room_id, branch_id, status, period_start, period_end, stay_from, stay_to, stay_days, due_date, total_amount, issued_on, issued_at, issued_by, created_by)
OVERRIDING SYSTEM VALUE
SELECT i.id, 1, i.code, k.contract_id, k.id, k.room_id, 1, 'nhap', k.period_start, k.period_end, k.period_start, k.period_end, k.period_days,
       k.period_end + i.due, i.total, NULL::date, NULL::timestamptz, NULL::bigint, 1
FROM _m CROSS JOIN (VALUES
 (1,'HD-000001',1,-2,'phat_hanh',5,3460000),(2,'HD-000002',1,-1,'phat_hanh',5,3526500),
 (3,'HD-000003',2,-1,'phat_hanh',30,2973000),(4,'HD-000004',2,-2,'phat_hanh',30,2550000),
 (5,NULL,1,0,'nhap',5,2800000)) i(id,code,cid,mo,st,due,total)
JOIN kythue k ON k.contract_id = i.cid AND k.period_start = (m0 + (i.mo||' months')::interval)::date;
INSERT INTO chitiet_hoadon (owner_id, invoice_id, line_no, line_type, description, service_id, reading_id, unit, quantity, unit_price, days_in_period, days_charged, persons_charged, amount)
SELECT 1, h.id, l.no, l.lt, l.descr, l.sid, rd.id, l.unit, l.qty, l.price,
       CASE WHEN l.lt IN ('tien_phong','dich_vu_phong') THEN k.period_days END, CASE WHEN l.lt IN ('tien_phong','dich_vu_phong') THEN k.period_days END, NULL, l.amt
FROM hoadon h JOIN kythue k ON k.id = h.period_id
JOIN (VALUES
 (1,1,'tien_phong','Tiền phòng',NULL::bigint,NULL::text,1.0,2800000.0,2800000::bigint),
 (1,2,'dien','Điện',1,'kWh',128.0,4000.0,512000),(1,3,'nuoc','Nước',2,'m³',8.0,18500.0,148000),
 (2,1,'tien_phong','Tiền phòng',NULL,NULL,1.0,2800000.0,2800000),
 (2,2,'dien','Điện',1,'kWh',140.0,4000.0,560000),(2,3,'nuoc','Nước',2,'m³',9.0,18500.0,166500),
 (3,1,'tien_phong','Tiền phòng',NULL,NULL,1.0,2500000.0,2500000),(3,2,'dich_vu_phong','Rác và vệ sinh',3,'phòng/kỳ',1.0,50000.0,50000),
 (3,3,'dien','Điện',1,'kWh',78.0,4000.0,312000),(3,4,'nuoc','Nước',2,'m³',6.0,18500.0,111000),
 (4,1,'tien_phong','Tiền phòng',NULL,NULL,1.0,2500000.0,2500000),(4,2,'dich_vu_phong','Rác và vệ sinh',3,'phòng/kỳ',1.0,50000.0,50000),
 (5,1,'tien_phong','Tiền phòng',NULL,NULL,1.0,2800000.0,2800000)
) l(iid,no,lt,descr,sid,unit,qty,price,amt) ON l.iid = h.id
LEFT JOIN chiso_diennuoc rd ON rd.contract_id = h.contract_id AND rd.period_id = h.period_id AND rd.service_id = l.sid AND l.lt IN ('dien','nuoc');
UPDATE hoadon SET status = 'phat_hanh', issued_on = period_end, issued_at = period_end::timestamptz, issued_by = 1, version = version + 1 WHERE id IN (1,2,3,4);
INSERT INTO thanhtoan (owner_id, branch_id, invoice_id, kind, amount, received_on, method, receipt_code, recorded_by)
SELECT 1, 1, h.id, 'thu', h.total_amount, h.period_end + 2, m, 'PT-00000' || h.id, 1
FROM hoadon h JOIN (VALUES (1,'tien_mat'),(4,'chuyen_khoan')) t(id,m) ON t.id = h.id;

-- Tiền cọc
INSERT INTO quyettoan_coc (id, owner_id, contract_id, settled_on, deposit_received, deduction_total, offset_total, refund_amount, shortfall_amount, status, completed_at, created_by)
OVERRIDING SYSTEM VALUE SELECT 1, 1, 4, actual_end_date, 2000000, 300000, 0, 1700000, 0, 'hoan_tat', now(), 1 FROM hopdong WHERE id = 4;
INSERT INTO giaodich_coc (owner_id, contract_id, settlement_id, txn_type, amount, txn_date, reason, recorded_by)
SELECT 1, h.id, t.sid, t.ty, t.amt, h.start_date + t.d, t.rs, 1
FROM hopdong h JOIN (VALUES (1,NULL::bigint,'nhan_coc',3000000,0,NULL::text),(2,NULL,'nhan_coc',2500000,0,NULL),(4,NULL,'nhan_coc',2000000,0,NULL),
  (4,1,'khau_tru',300000,360,'Hư hỏng cửa tủ'),(4,1,'hoan_coc',1700000,361,NULL)) t(cid,sid,ty,amt,d,rs) ON t.cid = h.id;
INSERT INTO datcoc (owner_id, room_id, holder_name, holder_phone, amount, received_on, hold_until, status)
VALUES (1, 5, 'Vũ Quang Huy', '0922333444', 1000000, current_date - 2, current_date + 7, 'dang_giu');

-- Tài sản, bàn giao
INSERT INTO taisan_phong (id, owner_id, room_id, name, quantity, condition_note, condition_noted_at, condition_noted_by) OVERRIDING SYSTEM VALUE VALUES
 (1,1,1,'Giường',1,'Tốt',now(),1),(2,1,1,'Tủ quần áo',1,'Tốt',now(),1),(3,1,1,'Quạt trần',1,'Hoạt động tốt',now(),1),(4,1,2,'Giường',1,'Tốt',now(),1);
INSERT INTO bienban_bangiao (id, owner_id, contract_id, room_id, kind, handover_date, general_note, status, confirmed_at, confirmed_by, recorded_by)
OVERRIDING SYSTEM VALUE SELECT 1, 1, 1, 1, 'nhan_phong', start_date, 'Bàn giao đủ', 'nhap', NULL, NULL, 1 FROM hopdong WHERE id = 1;
INSERT INTO chitiet_bangiao (owner_id, record_id, line_no, asset_id, asset_name, quantity, condition_text)
SELECT 1, 1, a.id, a.id, a.name, a.quantity, a.condition_note FROM taisan_phong a WHERE a.room_id = 1;
UPDATE bienban_bangiao SET version = version + 1, status = 'da_xac_nhan', confirmed_at = now(), confirmed_by = 1 WHERE id = 1;

-- Yêu cầu (người thuê nguoithue gửi từ phòng A101, HD-2026-001)
INSERT INTO yeucau (id, owner_id, code, kind, branch_id, room_id, contract_id, link_id, tenant_id, sender_account_id, description, status, assignee_name, submitted_at, accepted_at, completed_at)
OVERRIDING SYSTEM VALUE VALUES
 (1,1,'YC-0001','su_co',1,1,1,1,1,2,'Vòi nước trong nhà tắm bị rỉ','cho',NULL,now() - interval '1 day',NULL,NULL),
 (2,1,'YC-0002','su_co',1,1,1,1,1,2,'Bóng đèn phòng ngủ cháy','dang_xu_ly','Thợ điện Tám',now() - interval '4 days',now() - interval '3 days',NULL),
 (3,1,'YC-0003','gop_y',1,1,1,1,1,2,'Đề nghị lắp thêm đèn hành lang tầng 1','hoan_tat',NULL,now() - interval '10 days',now() - interval '9 days',now() - interval '9 days');
INSERT INTO phanhoi_yeucau (id, owner_id, request_id, body, assignee_name, responded_by) OVERRIDING SYSTEM VALUE VALUES
 (1,1,2,'Đã nhận, thợ điện sẽ qua vào chiều mai.','Thợ điện Tám',1),(2,1,3,'Cảm ơn góp ý, đã lắp thêm đèn.',NULL,1);
INSERT INTO lichsu_yeucau (owner_id, request_id, from_status, to_status, changed_by, changed_at, response_id) VALUES
 (1,1,NULL,'cho',2,now() - interval '1 day',NULL),
 (1,2,NULL,'cho',2,now() - interval '4 days',NULL),(1,2,'cho','dang_xu_ly',1,now() - interval '3 days',1),
 (1,3,NULL,'cho',2,now() - interval '10 days',NULL),(1,3,'cho','hoan_tat',1,now() - interval '9 days',2);

-- Thông báo
INSERT INTO thongbao (id, owner_id, kind, title, body, audience_type, invoice_id, contract_id, dedupe_key, created_by) OVERRIDING SYSTEM VALUE VALUES
 (1,1,'thu_cong','Thông báo cắt nước định kỳ','Ngày mai khu trọ cắt nước từ 8h đến 11h để bảo trì đường ống.','tat_ca',NULL,NULL,NULL,1),
 (2,1,'hoa_don_moi','Hóa đơn mới HD-000002','Hóa đơn tháng trước đã phát hành, vui lòng thanh toán đúng hạn.','tu_dong',2,NULL,'hoa_don_moi:hoadon:2',NULL),
 (3,1,'nhac_hop_dong','Hợp đồng sắp hết hạn','Hợp đồng HD-2026-002 sắp hết hạn trong vài ngày tới.','tu_dong',NULL,2,'nhac_hop_dong:hopdong:2:7',NULL);
INSERT INTO nguoinhan_thongbao (owner_id, notification_id, recipient_account_id, read_at) VALUES
 (1,1,2,NULL),(1,1,1,now()),(1,2,2,now()),(1,3,1,NULL);

-- Chi phí
INSERT INTO chiphi (owner_id, branch_id, room_id, category, description, amount, spent_on, performer, reference_no, recorded_by) VALUES
 (1,1,1,'sua_chua','Sửa vòi nước phòng A101',450000,current_date - 6,'Thợ nước Hai','CP-001',1),
 (1,1,NULL,'dien_nuoc_chung','Tiền điện khu vực chung dãy A',1200000,current_date - 3,NULL,'CP-002',1),
 (1,NULL,NULL,'khac','Phí vệ sinh định kỳ',300000,current_date - 1,'Công ty vệ sinh',NULL,1),
 (2,3,NULL,'bao_tri','Sơn lại hành lang',800000,current_date - 5,NULL,NULL,3);

-- Nhật ký mẫu
INSERT INTO nhatky (owner_id, actor_account_id, actor_role, action, entity_type, entity_id, after_data) VALUES
 (1,1,'chu_tro','seed.khoi_tao','hopdong',1,'{"code":"HD-2026-001"}');

-- Đặt lại các bộ đếm định danh
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT c.relname t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'id' AND a.attidentity <> '') LOOP
    EXECUTE format('SELECT setval(pg_get_serial_sequence(%L, ''id''), GREATEST(COALESCE((SELECT max(id) FROM %I), 0), 1), (SELECT max(id) FROM %I) IS NOT NULL)', r.t, r.t, r.t);
  END LOOP;
END $$;

# Hệ thống Quản lý Phòng trọ (SE104.R12 – Nhóm 3)

Ứng dụng web cho Chủ trọ và Người thuê. Backend NestJS 11 (Node 22, PostgreSQL qua `pg`), frontend React 18 + Vite + Ant Design, tiến trình nền (worker) cho nhắc việc và email.

## Chạy demo nhanh (Windows, PowerShell)

Cần có [Node.js 22+](https://nodejs.org) và git. Không cần cài PostgreSQL hay Docker: cơ sở dữ liệu chạy nhúng và tự nạp dữ liệu mẫu ở lần đầu.

```powershell
git clone https://github.com/Rod-HD/QuanLyPhongTro-Nhom3.git
cd QuanLyPhongTro-Nhom3
cd database; npm install; cd ..\backend; npm install; npm run build; cd ..\frontend; npm install; cd ..
```

Mở 3 cửa sổ PowerShell trong thư mục `QuanLyPhongTro-Nhom3`, để cả 3 chạy:

```powershell
# Cửa sổ 1 - cơ sở dữ liệu (cổng 5544), chờ dòng "SẴN SÀNG"
cd database; node dev-db.mjs

# Cửa sổ 2 - API (cổng 3000)
cd backend; $env:DATABASE_URL = "postgres://postgres:postgres@127.0.0.1:5544/qlpt"; npm start

# Cửa sổ 3 - giao diện (cổng 5173)
cd frontend; npm run dev
```

Mở http://localhost:5173 và đăng nhập:

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Chủ trọ | `chutro` | `Demo@1234` |
| Người thuê | `nguoithue` | `Demo@1234` |

- Lấy bản mới: `git pull`, rồi chạy lại `npm install` ở thư mục có thay đổi và `npm run build` trong `backend`.
- Đưa dữ liệu về như ban đầu: dừng cửa sổ 1, chạy `node dev-db.mjs --reset`.
- Báo lỗi cổng đã dùng: tắt chương trình đang chiếm cổng 5544, 3000 hoặc 5173.
- Mật khẩu ở trên chỉ dùng cho demo trên máy cá nhân.

Chi tiết cài đặt, kiểm thử, Docker và worker ở các mục bên dưới.

Lưu ý: `database/schema.sql`, `seed.sql`, `roles.sql` được **dựng lại từ từ điển dữ liệu**, không phải bản gốc của nhóm.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `backend/` | API `/api/v1` (cổng 3000), `src/worker.ts`, thử nghiệm `test/` |
| `frontend/` | SPA (cổng 5173, Vite proxy `/api` sang 3000) |
| `database/` | `schema.sql`, `roles.sql`, `seed.sql`, `dev-db.mjs` (PostgreSQL nhúng cho dev) |

## Cài và chạy trên Windows (Node, không cần Docker)

Yêu cầu: Node.js 22 trở lên. Cài vào `D:\Programs\nodejs` và thêm thư mục đó vào PATH. Mọi thư viện nằm trong `node_modules` của từng thư mục, không cài global.

```powershell
cd QuanLyPhongTro\database;  npm install
cd ..\backend;               npm install
cd ..\frontend;              npm install
```

Chạy bốn cửa sổ terminal:

```powershell
# 1. PostgreSQL nhúng, cổng 5544, dữ liệu ở QuanLyPhongTro\.pgdata (lần đầu tự nạp schema, roles, seed)
cd QuanLyPhongTro\database; node dev-db.mjs          # --reset để xóa db qlpt và nạp lại

# 2. API: build rồi chạy bản đã biên dịch
cd QuanLyPhongTro\backend
npm run build
$env:DATABASE_URL = "postgres://postgres:postgres@127.0.0.1:5544/qlpt"
npm start                                              # http://localhost:3000/api/v1, Swagger /api/docs

# 3. Worker (tùy chọn): nhắc việc 06:00 và chạy bù mỗi 15 phút; email chỉ bật khi EMAIL_ENABLED=true
cd QuanLyPhongTro\backend; npm run worker   # = node dist/worker.js, cần build trước, cùng DATABASE_URL

# 4. Giao diện
cd QuanLyPhongTro\frontend; npm run dev                # http://localhost:5173
```

Chế độ dev `npm run start:dev` (nay là `nest start --watch`) chưa chạy lại; bản `tsx` trước đó từng lỗi DI nên cách đã kiểm chứng là build + `npm start`.

Kiểm tra nhanh: `curl http://localhost:3000/api/v1/health` trả `{"status":"ok"}`. Kiểm thử backend: `npm test` trong `backend/`. Dựng bản chạy: `npm run build` ở `backend/` và `frontend/`.

Biến môi trường backend: `DATABASE_URL`, `PORT`, `SESSION_SECRET`, `COOKIE_SECURE`, `ALLOWED_ORIGINS`, `TRUST_PROXY`, `DB_POOL_MAX`, `FILE_DIR`, `EMAIL_ENABLED`, `SMTP_HOST|PORT|USER|PASS|FROM`. Mật khẩu `postgres/postgres` chỉ dùng cho máy dev.

## Chạy bằng docker-compose

**Chưa chạy thử**: máy nhóm không có Docker. `docker-compose.yml` có ba dịch vụ: `db` (postgres:17-alpine, tự nạp `schema.sql`, `roles.sql`, `seed.sql` lần đầu), `backend` (Dockerfile, `node dist/main.js`), `frontend` (nginx phục vụ SPA và chuyển `/api/`, công bố cổng 8080).

```bash
cd QuanLyPhongTro
cp .env.example .env     # điền DB_PASSWORD, SESSION_SECRET; ALLOWED_ORIGINS mặc định http://localhost:8080
docker compose up -d --build
docker compose logs -f backend
```

Mở `http://localhost:8080`. Compose có thêm dịch vụ `worker` (cùng image backend, `node dist/worker.js`, email tắt trừ khi `EMAIL_ENABLED=true`). Hạn chế đã biết: chỉ HTTP (chưa TLS), API nối bằng user `postgres`, và nạp cả seed (tài khoản demo). Chi tiết trong tài liệu triển khai `Trien_khai_va_van_hanh_He_thong_Quan_ly_Phong_tro_Nhom3.docx`.

## Đưa lên mạng: một đường link, ai cũng dùng được

### Cách 1 – Link tạm từ máy mình (Cloudflare Tunnel)

Máy phải bật và chạy suốt; tắt máy là link ngừng, mỗi lần chạy lại ra link mới.

1. Tải `cloudflared-windows-amd64.exe` từ https://github.com/cloudflare/cloudflared/releases, đổi tên thành `cloudflared.exe`.
2. Chạy CSDL như mục "Chạy demo nhanh" (cửa sổ 1).
3. Cửa sổ 2 – giao diện bản build: `cd frontend; npm run build; npx vite preview` (cổng 4173).
4. Cửa sổ 3 – tunnel: `.\cloudflared.exe tunnel --url http://localhost:4173`, chép link `https://....trycloudflare.com` nó in ra.
5. Cửa sổ 4 – API, thêm link vừa chép vào danh sách Origin:

```powershell
cd backend
$env:DATABASE_URL = "postgres://postgres:postgres@127.0.0.1:5544/qlpt"
$env:ALLOWED_ORIGINS = "http://localhost:4173,https://<LINK_VUA_CHEP>.trycloudflare.com"
$env:TRUST_PROXY = "true"
npm start
```

Gửi link `https://....trycloudflare.com` cho mọi người.

### Cách 2 – Link cố định (Render + Neon, gói miễn phí)

API và giao diện chạy chung một service theo `Dockerfile` và `render.yaml` ở gốc repo. Lần khởi động đầu, `backend/scripts/init-db.mjs` tự nạp `schema.sql` và `seed.sql` nếu CSDL còn trống (không nạp `roles.sql`).

1. **Neon** (https://neon.tech): đăng ký, tạo project (region Singapore), mở "Connect" và chép chuỗi kết nối dạng `postgresql://...neon.tech/neondb?sslmode=require`.
2. Đẩy mã lên GitHub (phải có `Dockerfile`, `render.yaml`, `.dockerignore` ở gốc repo).
3. **Render** (https://render.com): đăng nhập bằng GitHub, chọn **New → Blueprint**, chọn repo. Khi được hỏi `DATABASE_URL`, dán chuỗi Neon, rồi bấm **Apply**.
4. Chờ build xong (khoảng 5–10 phút). Link có dạng `https://qlpt-nhom3.onrender.com` (nếu tên đã bị dùng, Render thêm hậu tố).

Hạn chế của gói miễn phí: service ngủ sau khoảng 15 phút không có truy cập, lần mở sau mất 30–60 giây; tệp tải lên (ảnh phòng...) mất khi service khởi động lại; worker nhắc việc không chạy. Đưa CSDL về ban đầu: xóa và tạo lại database trong Neon, rồi trên Render chọn "Manual Deploy → Restart".

Đã kiểm trên máy (không có Docker): nạp CSDL trống bằng `init-db.mjs`, chạy lần hai thì bỏ qua; API chạy chế độ production với `PUBLIC_DIR` phục vụ giao diện, đăng nhập và Origin hoạt động đúng. Chưa build thử image Docker và chưa chạy thật trên Render/Neon.

## Tài khoản demo

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Chủ trọ | `chutro` | `Demo@1234` |
| Người thuê | `nguoithue` | `Demo@1234` |
| Chủ trọ thứ hai (thử cô lập dữ liệu, kỳ vọng 404) | `chutro2` | `Demo@1234` |

`seed.sql` dựng ví dụ AT-02 (hóa đơn 128×4.000 + 8×18.500 + 2.800.000 = 3.460.000 đồng). Đã đăng nhập thử thật cả ba tài khoản qua `POST /api/v1/auth/login` trên bản build (22:42). Đổi mật khẩu trước khi mở ra ngoài.

## Use case đã làm và chưa làm

Căn cứ: có route backend trong `backend/src/modules/` và có trang trong `frontend/src/pages/`, đọc từ mã tại thời điểm viết. Cột "Đã chạy kiểm tra" chỉ ghi khi nhóm thật sự gọi được; đã thử thật: health, đăng nhập ba tài khoản, danh sách phòng; các UC còn lại chưa được kiểm tra từ đầu đến cuối. Mã UC-18 và UC-26 không có trong SRS.

| UC | Chức năng | Backend | Frontend | Ghi chú |
|---|---|---|---|---|
| UC-01 | Đăng nhập, đăng xuất | Có | `Login` | |
| UC-02 | Tài khoản, thiết lập | Có | `Account`, `Settings` | Kèm nhận lời mời `AcceptInvite` |
| UC-03 | Tổng quan | Có | `Dashboard` | |
| UC-04 | Dãy trọ | Có | `Branches` | |
| UC-05 | Phòng trọ | Có | `Rooms`, `RoomDetail` | |
| UC-06 | Ảnh, tài sản, bàn giao | Có | `RoomDetail` | |
| UC-07 | Hồ sơ, liên kết người thuê | Có | `Tenants`, `TenantDetail` | Mời, xác nhận, thu hồi liên kết |
| UC-08 | Lập hợp đồng | Có | `ContractCreate` | |
| UC-09 | Cập nhật, gia hạn hợp đồng | Có | `ContractDetail` | |
| UC-10 | Kết thúc hợp đồng, quyết toán cọc | Có | `ContractTerminate` | |
| UC-11 | Bảng giá dịch vụ | Có | `Services` | |
| UC-12 | Chỉ số điện nước | Có | `MeterReadings` | |
| UC-13 | Lập, phát hành hóa đơn | Có | `Invoices`, `InvoiceDetail` | |
| UC-14 | Thanh toán | Có | `Payments` | Thu đủ một lần, đảo thu |
| UC-15 | Xuất hóa đơn, biên lai PDF | Có | `InvoiceDetail`, `Payments` | |
| UC-16 | Chi phí phát sinh | Có | `Expenses` | |
| UC-17 | Yêu cầu của người thuê | Có | `Requests` | |
| UC-19 | Thông báo, nhắc việc | Có | `Notifications` | Worker chạy riêng |
| UC-20 | Báo cáo thu chi | Có | `Reports` | Có xuất CSV |
| UC-21 | Xem phòng đang thuê (người thuê) | Có (`/my/rooms`) | Có (thẻ "Phòng của tôi" ở trang chủ người thuê) | — |
| UC-22 | Xem hợp đồng (người thuê) | Có | `MyContract` | |
| UC-23 | Xem chỉ số điện nước | Có | `MyReadings` | |
| UC-24 | Xem hóa đơn | Có | `MyInvoices`, `MyInvoiceDetail` | |
| UC-25 | Gửi, hủy yêu cầu | Có | `MyRequests` | |
| UC-27 | Nhận thông báo | Có | `MyNotifications` | |

Chưa làm hoặc chưa đầy đủ: `rls_optional.sql` có (nhóm backend báo đã nạp và kiểm trong `database/test.mjs`, 101/101 đạt) nhưng dev-db và compose không nạp; thanh toán một phần chưa hỗ trợ (thu đủ một lần); compose chưa có TLS và chưa chạy thử; chưa thử SMTP thật và `pg_dump`/`pg_restore`. Đã đo tải với 500 phòng, 10.000 hóa đơn, 20 phiên và diễn tập khôi phục bằng cách chép thư mục dữ liệu; kết quả nằm trong tài liệu kiểm thử.

## Thông tin về quá trình cộng tác với AI

### Model sử dụng và Prompt

Model: Claude Pro (Sonnet 5.5).

Prompt (nguyên văn):

> Bạn là thành viên nhóm 3 – lớp SE104.R12, đồ án "Phần mềm quản lý phòng trọ" (ứng dụng web; Chủ trọ là tác nhân chính, Người thuê là tác nhân phối hợp).
>
> BỐI CẢNH
> Đọc kỹ các tài liệu đính kèm: SRS V5, Thiết kế – mô hình hóa, Thiết kế kiến trúc, Thiết kế dữ liệu, schema.sql, seed.sql, rls_optional.sql, tài liệu Thiết kế giao diện. Giữ nguyên mã UC, FR, NFR, BR, AT, ĐX, ADR, DL. Không thêm chức năng ngoài SRS; không tích hợp thanh toán trực tuyến.
>
> VIỆC CẦN LÀM
> Xây dựng website quản lý phòng trọ chạy được, theo đúng kiến trúc và thiết kế dữ liệu:
> - Frontend: React + TypeScript + Vite, Ant Design, TanStack Query, React Hook Form + Zod.
> - Backend: Node.js (LTS) + NestJS + TypeScript, REST API theo OpenAPI, decimal.js cho tiền (BR-08).
> - CSDL: PostgreSQL, dùng đúng schema.sql, seed.sql, rls_optional.sql đã có; không tự đổi lược đồ.
> - Hai cổng Chủ trọ và Người thuê, đủ UC-01 đến UC-27 theo SRS V5, giao diện bám tài liệu Thiết kế giao diện.
> - Hiện thực các cơ chế: phiên phía máy chủ và CSRF, phân quyền ba bước (ngoài phạm vi trả 404), giao dịch và khóa dòng, Idempotency-Key, khóa lạc quan (version), trạng thái suy ra bằng StatusPolicy, nhật ký kiểm toán, outbox email và worker nhắc việc.
> - Làm theo từng increment (mục 4.6 của tài liệu kiến trúc). Sau mỗi increment phải build và chạy thử, báo ĐÚNG kết quả. Nếu một lượt trả lời không đủ, ghi rõ phần đã xong và điểm cần tiếp tục, tôi sẽ nhắn "tiếp tục".
>
> SẢN PHẨM GIAO
> 1. Mã nguồn đóng gói .zip: frontend, backend, scripts SQL, docker-compose, .env.example (không chứa khóa thật).
> 2. README.md: cách cài và chạy, tài khoản demo từ seed.sql, danh sách UC đã làm và chưa làm.
> 3. Cuối README.md có mục "Thông tin về quá trình cộng tác với AI": model, prompt đã dùng, bảng STT | Hạng mục | Sản phẩm AI tạo | Nhóm đối chiếu với | Nội dung điều chỉnh | Duyệt. Mọi hàng ghi "☒ Duyệt   ☐ Không duyệt", hàng không điều chỉnh ghi "—", kèm câu "Nhóm đã xem xét và duyệt toàn bộ nội dung trên."
> 4. Trong website có trang "Giới thiệu đồ án" ghi thông tin nhóm và phần AI hỗ trợ.
>
> QUY TẮC
> - Nếu môi trường không chạy được Node hoặc PostgreSQL, nói rõ giới hạn, vẫn giao mã nguồn kèm hướng dẫn kiểm tra.
> - Không bịa kết quả build hay kiểm thử.
> - Chỉ báo đã tạo file khi có file .zip thật để tải.

### Làm rõ đóng góp của Nhóm và AI

| STT | Hạng mục | Sản phẩm AI tạo | Nhóm đối chiếu với | Nội dung điều chỉnh | Duyệt |
|---|---|---|---|---|---|
| 1 | Hướng dẫn chạy trên Windows | Các lệnh cài và chạy bốn tiến trình | `package.json`, `database/dev-db.mjs`, `backend/src/*.ts` | Bản tsx của `start:dev` từng lỗi DI nên dùng build + `npm start`; cập nhật theo script `worker` mới; ghi rõ mật khẩu dev | ☒ Duyệt   ☐ Không duyệt |
| 2 | Hướng dẫn docker-compose | Mô tả dịch vụ và cách chạy | `docker-compose.yml`, `.env.example`, Dockerfile | Ghi rõ chưa chạy thử; cập nhật khi compose thêm worker; còn thiếu TLS | ☒ Duyệt   ☐ Không duyệt |
| 3 | Tài khoản demo | Bảng tài khoản | `database/seed.sql` | — | ☒ Duyệt   ☐ Không duyệt |
| 4 | Danh sách UC | Bảng đã làm, chưa làm | Route backend, trang frontend | Chỉ đối chiếu sự có mặt của mã, chưa kiểm hành vi; UC-21 ghi hiển thị ở thẻ "Phòng của tôi" trên trang chủ người thuê | ☒ Duyệt   ☐ Không duyệt |

Nhóm đã xem xét và duyệt toàn bộ nội dung trên.

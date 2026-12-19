# Rubik Solver Pro — Web (PC & Mobile) + Android APK

Ứng dụng giải **Rubik 3×3×3** (thuật toán **Kociemba 2-Phase ≤ 22 bước**) và **Pyraminx** chạy hoàn toàn ngoại tuyến từ thư mục `www/` (`index.html` + `kociemba.js`), tối ưu cho **trình duyệt PC** (bố cục 2 cột, cuộn zoom 3D, hover chuột, phím tắt `Space` / `←` `→`), **trình duyệt Mobile** và đóng gói **Android APK** qua Capacitor + GitHub Actions.

## Chạy bản Web (PC & Mobile)

Thư mục `www/` là web tĩnh 100%, không cần bước build phức tạp:
- **Cloudflare Pages / Vercel / Netlify:** Trỏ Build output directory (hoặc Publish directory) về `www`, Build command để trống.
- **GitHub Pages:** Deploy trực tiếp thư mục `www/` (nên dùng HTTPS để mở Camera / Webcam quét HSV).
- **Chạy thử trên máy tính:** `npx serve www` hoặc `python3 -m http.server 8080 -d www` rồi mở `http://localhost:8080`.

## Cấu trúc thư mục

```text
your-repo/
├── www/
│   ├── index.html                  # Giao diện Web PC/Mobile & WebView Android
│   └── kociemba.js                 # Bộ giải Rubik 3x3 ngoại tuyến <= 22 bước
├── capacitor.config.json           # Cấu hình Capacitor (com.khanhhung.rubiksolver)
├── package.json                    # Dependencies @capacitor/core, cli, android
└── .github/
    └── workflows/
        └── build-apk.yml           # Tự build APK, tạo tag & xuất link tải trực tiếp
```

## Cách tự tạo tag & lấy link tải APK trực tiếp

### Cách 1: Tự động hoàn toàn (push lên `main`/`master`)
1. Push code lên nhánh `main` (hoặc `master`).
2. Workflow tự động build `app-debug.apk`, tạo tag `v1.0.<run_number>`, đăng lên **GitHub Releases** và in **link tải trực tiếp** ngay trong trang tóm tắt **Actions**!

### Cách 2: Tạo tag bằng 1 lệnh Git
```bash
git tag -a v1.0.1 -m "Rubik Solver Pro v1.0.1" && git push origin v1.0.1
```

### Cách 3: Chạy thủ công trên GitHub
1. Vào tab **Actions** → chọn **Build Rubik Solver Pro APK** → bấm **Run workflow**.
2. Nhập tên tag tùy chọn (hoặc để trống để tự tạo `v1.0.<run_number>`).
3. Mở trang chạy xong để copy **link tải APK trực tiếp** (hoặc tải trong mục **Releases** / **Artifacts**).

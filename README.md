# Rubik Solver Pro — Android APK (Capacitor + GitHub Actions)

Ứng dụng giải **Rubik 3×3×3** và **Pyraminx** chạy hoàn toàn ngoại tuyến (`www/index.html`) kèm cấu hình **Capacitor** và workflow **GitHub Actions** tự động build `.apk`, tự tạo **Git tag** và xuất **link tải trực tiếp** qua GitHub Releases.

## Cấu trúc thư mục cần đưa lên GitHub

```text
your-repo/
├── www/
│   └── index.html                  # Ứng dụng Rubik 3x3 & Pyraminx ngoại tuyến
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

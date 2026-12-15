# Rubik Solver Pro — Android APK (Capacitor + GitHub Actions)

Ứng dụng giải **Rubik 3×3×3** và **Pyraminx** chạy hoàn toàn ngoại tuyến (`www/index.html`) kèm cấu hình **Capacitor** và workflow **GitHub Actions** để tự động build file `.apk`.

## Cấu trúc thư mục cần đưa lên GitHub

```text
your-repo/
├── www/
│   └── index.html                  # Ứng dụng Rubik 3x3 & Pyraminx ngoại tuyến
├── capacitor.config.json           # Cấu hình Capacitor (com.khanhhung.rubiksolver)
├── package.json                    # Dependencies @capacitor/core, cli, android
└── .github/
    └── workflows/
        └── build-apk.yml           # Workflow tự động build app-debug.apk
```

## Cách lấy file `.apk` sau khi push lên GitHub

1. Push code lên nhánh `main` (hoặc `master`).
2. Vào tab **Actions** trên repository GitHub.
3. Chọn workflow **Build Rubik Solver Pro APK** (hoặc bấm **Run workflow** để chạy thủ công).
4. Đợi build hoàn tất (~2–4 phút), kéo xuống mục **Artifacts**.
5. Tải về **`RubikSolverPro-debug-apk`**, giải nén lấy file `app-debug.apk` và cài trực tiếp lên điện thoại Android.

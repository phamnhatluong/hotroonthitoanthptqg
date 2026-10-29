#!/bin/sh
# Tải @mediapipe/tasks-vision (bản ghim) về vendor/mediapipe/ để camera tư thế chạy KHÔNG phụ thuộc CDN.
# Cần Node/npm và kết nối mạng. Chạy ở thư mục gốc dự án:  sh tools/vendor-mediapipe.sh [phiên-bản]
# Sau đó commit vendor/mediapipe/vision_bundle.mjs và vendor/mediapipe/wasm/*.
set -e
VER="${1:-0.10.21}"
cd "$(dirname "$0")/.."
TMP="$(mktemp -d)"
( cd "$TMP" && npm pack "@mediapipe/tasks-vision@$VER" >/dev/null && tar xzf mediapipe-tasks-vision-*.tgz )
cp "$TMP/package/vision_bundle.mjs" vendor/mediapipe/
mkdir -p vendor/mediapipe/wasm && cp "$TMP/package/wasm/"* vendor/mediapipe/wasm/
rm -rf "$TMP"
echo "Đã chép MediaPipe tasks-vision $VER vào vendor/mediapipe/"
ls -la vendor/mediapipe vendor/mediapipe/wasm

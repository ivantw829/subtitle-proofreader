#!/bin/sh
# 從 assets/icon.svg 輸出所有 PNG 圖示。
# 需要 rsvg-convert（macOS：brew install librsvg）。
set -eu

cd "$(dirname "$0")/.."

if ! command -v rsvg-convert >/dev/null 2>&1; then
  echo "找不到 rsvg-convert，請先安裝 librsvg（macOS：brew install librsvg）" >&2
  exit 1
fi

render() {
  rsvg-convert -w "$1" -h "$1" assets/icon.svg -o "assets/$2"
  echo "已輸出 assets/$2（${1}×${1}）"
}

render 512 icon-512.png
render 180 apple-touch-icon.png
render 32 favicon-32.png

#!/bin/sh
# 從 scripts/og-card.html 輸出分享卡片 assets/og-image.png（1200×630）。
# 需要 Google Chrome，路徑可用 CHROME 環境變數覆寫。
set -eu

cd "$(dirname "$0")/.."

CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT

"$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$PROFILE" \
  --allow-file-access-from-files --force-device-scale-factor=1 \
  --window-size=1200,630 --screenshot="$PWD/assets/og-image.png" \
  "file://$PWD/scripts/og-card.html" >/dev/null 2>&1

echo "已輸出 assets/og-image.png（1200×630）"

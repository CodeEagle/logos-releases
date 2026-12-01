#!/usr/bin/env bash
# 首次一键开启 CodeEagle/logos-releases 的 GitHub Pages（指向已就绪的 gh-pages 分支）
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

REPO="CodeEagle/logos-releases"

if gh api "repos/${REPO}/pages" >/dev/null 2>&1; then
  echo "[ok] GitHub Pages 已开启："
  gh api "repos/${REPO}/pages" --jq '{html_url, status, build_type, source}'
else
  echo "[enable] 正在为 ${REPO} 开启 GitHub Pages (branch: gh-pages, path: /)..."
  gh api -X POST "repos/${REPO}/pages" \
    -f 'source[branch]=gh-pages' \
    -f 'source[path]=/' \
    --jq '{html_url, status, source}'
fi

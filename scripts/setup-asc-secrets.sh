#!/usr/bin/env bash
# 一键将本机 App Store Connect API Key (ASC_KEY_ID / ASC_ISSUER_ID / AuthKey_*.p8) 与分发证书写入
# CodeEagle/logos-releases 的 GitHub Actions Secrets，并可立即触发云端 iOS TestFlight 上传。
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

PUBLIC_CI_REPO="CodeEagle/logos-releases"

if [[ -z "${ASC_KEY_ID:-}" || -z "${ASC_ISSUER_ID:-}" || -z "${ASC_PRIVATE_KEY_PATH:-}" ]]; then
  cat <<'EOF'
用法:
  ASC_KEY_ID="XXXXXXXXXX" \
  ASC_ISSUER_ID="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" \
  ASC_PRIVATE_KEY_PATH="/path/to/AuthKey_XXXXXXXXXX.p8" \
  [IOS_CERT_P12_PATH="/path/to/AppleDistribution.p12" IOS_P12_PASSWORD="..."] \
  [IOS_PROVISION_PROFILE_PATH="/path/to/Logos_AppStore.mobileprovision"] \
  bash scripts/setup-asc-secrets.sh [--trigger]
EOF
  exit 1
fi

if [[ ! -f "$ASC_PRIVATE_KEY_PATH" ]]; then
  echo "❌ 找不到私钥文件: $ASC_PRIVATE_KEY_PATH"
  exit 1
fi

echo "==> Writing ASC_KEY_ID, ASC_ISSUER_ID & ASC_PRIVATE_KEY_BASE64 to ${PUBLIC_CI_REPO}..."
printf '%s' "$ASC_KEY_ID" | gh secret set ASC_KEY_ID --repo "$PUBLIC_CI_REPO"
printf '%s' "$ASC_ISSUER_ID" | gh secret set ASC_ISSUER_ID --repo "$PUBLIC_CI_REPO"
base64 -i "$ASC_PRIVATE_KEY_PATH" | tr -d '\n' | gh secret set ASC_PRIVATE_KEY_BASE64 --repo "$PUBLIC_CI_REPO"

if [[ -n "${IOS_CERT_P12_PATH:-}" && -f "${IOS_CERT_P12_PATH}" ]]; then
  echo "==> Writing IOS_BUILD_CERTIFICATE_BASE64 & IOS_P12_PASSWORD..."
  base64 -i "$IOS_CERT_P12_PATH" | tr -d '\n' | gh secret set IOS_BUILD_CERTIFICATE_BASE64 --repo "$PUBLIC_CI_REPO"
  printf '%s' "${IOS_P12_PASSWORD:-}" | gh secret set IOS_P12_PASSWORD --repo "$PUBLIC_CI_REPO"
fi

if [[ -n "${IOS_PROVISION_PROFILE_PATH:-}" && -f "${IOS_PROVISION_PROFILE_PATH}" ]]; then
  echo "==> Writing IOS_PROVISION_PROFILE_BASE64..."
  base64 -i "$IOS_PROVISION_PROFILE_PATH" | tr -d '\n' | gh secret set IOS_PROVISION_PROFILE_BASE64 --repo "$PUBLIC_CI_REPO"
fi

echo "✅ App Store Connect Secrets 已配置完成！"
if [[ "${1:-}" == "--trigger" ]]; then
  gh workflow run logos-testflight.yml --repo "$PUBLIC_CI_REPO"
  echo "🚀 已触发云端 iOS TestFlight 归档上传流水线！"
fi

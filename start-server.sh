#!/bin/zsh
# Source shell profile for proxy settings (if needed in China)
source ~/.zshrc 2>/dev/null || true
source ~/.zprofile 2>/dev/null || true

# Uncomment and set your proxy if you're behind a firewall
# export HTTP_PROXY=http://127.0.0.1:1097
# export HTTPS_PROXY=http://127.0.0.1:1097
# export NO_PROXY=localhost,127.0.0.1,::1,.local

cd "$(dirname "$0")"
exec node server.js

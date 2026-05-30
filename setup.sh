#!/bin/bash
set -e

echo "=== Tim 安装脚本 ==="

# 安装依赖
npm install

# 复制配置文件
if [ ! -f .env ]; then
  cp .env.example .env
  echo "✅ 已创建 .env，请填入你的 API keys"
else
  echo "⚠️  .env 已存在，跳过"
fi

# 创建缓存目录
mkdir -p cache/tts

echo ""
echo "=== 接下来 ==="
echo "1. 编辑 .env 填入所有 API keys"
echo "2. 启动网易云音乐 API：npm run ncm  （另开一个终端）"
echo "3. 登录网易云：访问 http://localhost:3001 完成扫码登录"
echo "4. 启动 Tim：npm start"
echo "5. 打开浏览器：http://localhost:3000"
echo ""
echo "（将 http://localhost:3000 添加到手机主屏幕即可作为 PWA 使用）"

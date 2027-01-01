#!/bin/sh
# =====================================================================
# build.sh — 生产构建：安装服务端依赖并生成可运行产物 dist/
# 适用于「一个 Node 进程同时托管前端页面与 /api 接口」的云托管环境。
#   产物结构：dist/index.html + dist/*.js|css + dist/server/* + dist/node_modules
#   启动命令：dist/run.sh（内部执行 node server/server.js，读取 PORT）
# 本地验证：sh build.sh && (cd dist && PORT=8000 sh run.sh)
# =====================================================================
set -eu

export NPM_CONFIG_REGISTRY='https://registry.npmjs.org/'

# 1) 安装服务端依赖（锁文件在 server/package-lock.json）
cd server
npm ci --registry='https://registry.npmjs.org/'
cd ..

# 2) 重新生成产物目录
rm -rf dist
mkdir -p dist/server

# 3) 前端静态资源（前端零构建，直接复制）
cp index.html styles.css ./*.js dist/

# 4) 服务端源码与依赖
cp server/server.js server/api.js server/db.js dist/server/
cp -R server/node_modules dist/node_modules

# 5) 运行时启动脚本
cp run.sh dist/run.sh
chmod 755 dist/run.sh

echo "[build] dist/ 已生成，可执行：cd dist && PORT=8000 sh run.sh"

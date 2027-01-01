# =====================================================================
# run.ps1 — Windows 版启动脚本（前端页面 + /api 接口同一进程）
# 在仓库根目录执行：前端取根目录 index.html
# 在 dist 目录执行：前端取 dist\index.html（生产形态）
# 端口：优先读 PORT，默认 8000；监听地址读 HOST，默认 0.0.0.0
# =====================================================================
$ErrorActionPreference = 'Stop'

if (-not $env:PORT) { $env:PORT = '8000' }
if (-not $env:HOST) { $env:HOST = '0.0.0.0' }

node server/server.js

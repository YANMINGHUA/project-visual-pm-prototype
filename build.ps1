# =====================================================================
# build.ps1 — Windows 版生产构建：安装服务端依赖并生成可运行产物 dist\
# 与 build.sh 等价，供没有 Git Bash / WSL 的 Windows 环境使用。
#   产物结构：dist\index.html + dist\*.js|css + dist\server\* + dist\node_modules
#   启动：cd dist; .\run.ps1        （Linux 容器仍用 dist\run.sh）
# =====================================================================
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
$env:NPM_CONFIG_REGISTRY = 'https://registry.npmjs.org/'

# 1) 安装服务端依赖（锁文件在 server\package-lock.json）
Push-Location (Join-Path $root 'server')
try {
  npm ci --registry='https://registry.npmjs.org/'
  if ($LASTEXITCODE -ne 0) { throw 'npm ci 失败' }
} finally {
  Pop-Location
}

# 2) 重新生成产物目录
$dist = Join-Path $root 'dist'
if (Test-Path -LiteralPath $dist) { Remove-Item -LiteralPath $dist -Recurse -Force }
New-Item -ItemType Directory -Path (Join-Path $dist 'server') -Force | Out-Null

# 3) 前端静态资源（前端零构建，直接复制）
Copy-Item (Join-Path $root 'index.html') $dist
Copy-Item (Join-Path $root 'styles.css') $dist
Get-ChildItem -LiteralPath $root -Filter *.js -File | ForEach-Object { Copy-Item $_.FullName $dist }

# 4) 服务端源码与依赖
foreach ($f in @('server.js', 'api.js', 'db.js')) {
  Copy-Item (Join-Path $root "server\$f") (Join-Path $dist 'server')
}
Copy-Item -Recurse (Join-Path $root 'server\node_modules') (Join-Path $dist 'node_modules')

# 5) 运行时启动脚本（两套都放，按宿主系统择一执行）
Copy-Item (Join-Path $root 'run.sh') $dist
Copy-Item (Join-Path $root 'run.ps1') $dist

Write-Host '[build] dist 已生成，启动方式：cd dist; .\run.ps1'

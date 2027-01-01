/* =====================================================================
 * server/server.js — 启动入口
 *   node server/server.js            # 默认 http://0.0.0.0:8000（读 PORT 环境变量）
 *   PORT=3000 node server/server.js  # 自定义端口
 * 同时提供：
 *   1) /api/*  真实后端接口（账号 / 项目 / 成员 / 任务 / 审批，落 SQLite）
 *   2) 静态资源  原型页面本身，因此同一个地址即可打开「服务端模式」前端
 * ===================================================================== */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const db = require('./db');
const api = require('./api');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8000);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function isBlocked(rel) {
  const first = rel.split(/[\\/]/)[0];
  if (first === 'server') { return true; }
  if (first.charAt(0) === '.') { return true; }
  if (/\.db(-wal|-shm)?$/i.test(rel)) { return true; }
  return false;
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (!rel) { rel = 'index.html'; }
  if (isBlocked(rel)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }
  const file = path.resolve(ROOT, rel);
  if (file.indexOf(ROOT) !== 0) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }
  fs.stat(file, function (err, stat) {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache'
    });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
}

db.init();

const server = http.createServer(function (req, res) {
  let url;
  try {
    url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Bad Request');
    return;
  }
  if (url.pathname.indexOf('/api/') === 0 || url.pathname === '/api') {
    api.handle(req, res, url).then(function (handled) {
      if (!handled) { api.sendJSON(res, 404, { error: '接口不存在' }); }
    }).catch(function (err) {
      api.sendJSON(res, err.status || 500, { error: err.message || '服务端异常' });
    });
    return;
  }
  serveStatic(req, res, url.pathname);
});

server.listen(PORT, HOST, function () {
  const addr = server.address();
  console.log('[pm-server] 蓝图项目作战室 · 服务端模式已启动');
  console.log('[pm-server] 地址: http://' + addr.address + ':' + addr.port);
  console.log('[pm-server] 数据库: ' + db.DB_FILE);
  console.log('[pm-server] 内置演示账号默认密码: ' + db.SEED_PASSWORD);
});

process.on('SIGINT', function () {
  console.log('\n[pm-server] 正在关闭…');
  server.close(function () { process.exit(0); });
});

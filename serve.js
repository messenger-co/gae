// Tiny local web server: node serve.js, then open http://localhost:8123
const http = require('http'), fs = require('fs'), path = require('path');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
http.createServer((req, res) => {
  const name = path.basename(decodeURIComponent(req.url.split('?')[0])) || 'index.html';
  fs.readFile(path.join(__dirname, name), (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).on('error', e => console.log(e.code === 'EADDRINUSE' ? 'The game is already running: http://localhost:8123' : e.message))
  .listen(8123, '127.0.0.1', () => console.log('Game running: http://localhost:8123  (close this window to stop)'));

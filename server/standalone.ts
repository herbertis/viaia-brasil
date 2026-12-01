import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { handleViaIAApiRequest } from './router.ts';

const PORT = Number(process.env.PORT || 3001);
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const server = http.createServer(async (req, res) => {
  const handled = await handleViaIAApiRequest(req, res);
  if (handled) return;

  // Em produção, servir o bundle estático compilado em dist/
  if (fs.existsSync(DIST_DIR)) {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    let filePath = path.join(
      DIST_DIR,
      reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname
    );
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }
    const ext = path.extname(filePath);
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(
    JSON.stringify({
      service: 'ViaIA Backend Standalone',
      hint: 'Execute `npm run build` para servir o frontend ou acesse via `npm run dev`.',
    })
  );
});

server.listen(PORT, () => {
  console.log(`✈️  ViaIA Brasil API & Web rodando em http://localhost:${PORT}`);
});

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDevicesPath = path.resolve(__dirname, 'devices.json');

function devicesJsonPlugin(): Plugin {
  const serveDevicesJson: Connect.NextHandleFunction = (req, res, next) => {
    const pathname = req.url?.split('?')[0];
    if (pathname === '/devices.json') {
      try {
        const content = fs.readFileSync(rootDevicesPath, 'utf-8');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(content);
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: `Failed to read devices.json: ${String(err)}` }));
      }
      return;
    }

    if (pathname === '/api/devices' && (req.method === 'POST' || req.method === 'PUT')) {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        try {
          const body = Buffer.concat(chunks).toString('utf-8');
          const parsed = JSON.parse(body) as { version?: unknown; devices?: unknown };
          if (
            !parsed ||
            typeof parsed !== 'object' ||
            parsed.version !== 1 ||
            !Array.isArray(parsed.devices) ||
            parsed.devices.length === 0
          ) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Invalid devices registry payload.' }));
            return;
          }
          const formatted = JSON.stringify(parsed, null, 2) + '\n';
          fs.writeFileSync(rootDevicesPath, formatted, 'utf-8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: true, count: parsed.devices.length }));
        } catch (err) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: `Failed to save devices.json: ${String(err)}` }));
        }
      });
      return;
    }

    next();
  };

  return {
    name: 'serve-root-devices-json',
    configureServer(server) {
      server.middlewares.use(serveDevicesJson);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveDevicesJson);
    },
    generateBundle() {
      const content = fs.readFileSync(rootDevicesPath, 'utf-8');
      this.emitFile({
        type: 'asset',
        fileName: 'devices.json',
        source: content,
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), devicesJsonPlugin()],
  server: {
    port: 5173,
  },
});

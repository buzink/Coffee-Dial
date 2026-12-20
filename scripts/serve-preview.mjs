// Serve the built staging artifact with local fixtures available to browser tests only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const types = {
    '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
    '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2'
};
createServer(async (req, res) => {
    try {
        const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        const path = pathname === '/' ? '/index.html' : pathname;
        const fixture = path.startsWith('/tests/fixtures/');
        const root = resolve(fixture ? 'tests/fixtures' : 'dist');
        const name = resolve(root, '.' + (fixture ? path.slice('/tests/fixtures'.length) : path));
        if (!name.startsWith(root + sep)) throw Error();
        const data = await readFile(name);
        res.writeHead(200, { 'Content-Type': types[extname(name)] || 'application/octet-stream' });
        res.end(data);
    } catch {
        res.writeHead(404).end();
    }
}).listen(4273, '127.0.0.1', 512);

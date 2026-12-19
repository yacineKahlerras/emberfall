import { defineConfig, type Plugin } from 'vite';
import { resolve } from 'node:path';

/**
 * Hands the game's start-up to the inline loading screen in index.html.
 * Vite would normally emit <script type="module" src=main.js> plus modulepreload links,
 * and the page would sit on a static screen while ~6 MB downloads. Instead we remove those
 * tags and write a manifest of the files with their real byte sizes: the loader streams them
 * (showing true progress, since gzip makes Content-Length meaningless), then starts the game
 * from the browser cache.
 */
function bootManifest(): Plugin {
  let base = '/';
  return {
    name: 'emberfall-boot-manifest',
    apply: 'build',
    configResolved(c) {
      base = c.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle || !ctx.filename.endsWith('index.html')) return html;
        const size = (url: string) => {
          const f = ctx.bundle![url.startsWith(base) ? url.slice(base.length) : url];
          if (!f) return 0;
          return Buffer.byteLength(f.type === 'chunk' ? f.code : f.source);
        };
        let entry = '';
        const files: [string, number][] = [];
        html = html.replace(/\s*<script type="module" crossorigin src="([^"]+)"><\/script>/, (_m, src: string) => {
          entry = src;
          return '';
        });
        html = html.replace(/\s*<link rel="modulepreload" crossorigin href="([^"]+)">/g, (_m, href: string) => {
          files.push([href, size(href)]);
          return '';
        });
        if (!entry) return html;
        files.unshift([entry, size(entry)]);
        return html.replace(
          '</head>',
          `  <script>window.__EMB = ${JSON.stringify({ entry, files })};</script>\n  </head>`,
        );
      },
    },
  };
}

export default defineConfig({
  plugins: [bootManifest()],
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        car: resolve(__dirname, 'car.html'),
      },
    },
  },
});

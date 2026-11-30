import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, '');
  const upstream = env.MODEL_API_UPSTREAM?.trim();
  let proxy: Record<string, { target: string; changeOrigin: boolean }> | undefined;
  if (upstream) {
    const target = new URL(upstream);
    if (!['http:', 'https:'].includes(target.protocol) || target.pathname !== '/' || target.search || target.hash || target.username || target.password) {
      throw new Error('MODEL_API_UPSTREAM must be an HTTP(S) origin without a path or credentials.');
    }
    proxy = { '/api/v1': { target: target.origin, changeOrigin: true } };
  }
  return {
    root: 'app', envDir: import.meta.dirname, publicDir: 'public',
    plugins: [tailwindcss()], resolve: { dedupe: ['react', 'react-dom'] },
    server: { host: 'localhost', port: 3000, strictPort: true, proxy },
    preview: { host: 'localhost', port: 4173, strictPort: true, proxy },
    build: { target: 'esnext', outDir: resolve(import.meta.dirname, 'app/dist'), emptyOutDir: true,
      minify: mode === 'production', sourcemap: mode !== 'production',
      rolldownOptions: { output: { codeSplitting: { groups: [
        { name: 'three', test: /\/node_modules\/three\// },
        { name: 'react-runtime', test: /\/node_modules\/(?:react|react-dom|@react-three)\// },
      ] } } } },
  };
});

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const envDir = fileURLToPath(new URL('../../', import.meta.url));
  const env = loadEnv(mode, envDir, 'API_PROXY_');
  return {
    envDir,
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    build: { rolldownOptions: { output: { codeSplitting: { groups: [
      { name: 'validation', test: /node_modules[\\/]zod[\\/]/ },
      { name: 'routing', test: /node_modules[\\/](?:react-router|react-router-dom)[\\/]/ },
      { name: 'react-runtime', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
    ] } } } },
    server: { host: '0.0.0.0', port: 5173, strictPort: true, proxy: { '/api': { target: env.API_PROXY_TARGET || 'http://127.0.0.1:3001' } } },
    preview: { host: '127.0.0.1', port: 4173 },
  };
});

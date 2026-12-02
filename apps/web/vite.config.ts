import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const ruta = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ mode }) => {
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') };
  return {
    // En GitHub Pages el sitio vive en /<repositorio>/
    base: env.BASE_PATH ?? '/',
    plugins: [react()],
    resolve: {
      // El portal nunca usa el código de servidor: en modo demo los casos de uso de
      // los microservicios se ejecutan en el navegador con estas versiones.
      alias: {
        '@erp/shared': ruta('../../packages/shared/src/browser.ts'),
        'node:crypto': ruta('./src/demo/node-crypto-shim.ts'),
      },
    },
    server: {
      port: 5173,
      proxy: { '/api': env.GATEWAY_URL ?? 'http://localhost:8080' },
    },
  };
});

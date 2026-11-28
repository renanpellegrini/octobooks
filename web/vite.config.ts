import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Em desenvolvimento, /api vai para o TESTE (porta 8091), nunca para a produção. No build, o app é
// copiado para server/pb_public e servido pelo próprio PocketBase.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, proxy: { '/api': process.env.OCTO_API || 'http://127.0.0.1:8091' } },
  build: { outDir: '../server/pb_public', emptyOutDir: true },
})

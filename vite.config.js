import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
export default defineConfig({
  server: {fs: {deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.local/**']}},
  optimizeDeps: { exclude: ['sculta-3d'] },
  plugins: [viteSingleFile()],
  build: { target: 'es2022' }
})

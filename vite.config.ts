import { defineConfig } from 'vite'
export default defineConfig({
  server: { proxy: { '/api/woods': 'http://127.0.0.1:8090', '/api/files': 'http://127.0.0.1:8090' } },
})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  plugins: [react(), tailwind()],
  test: { environment: 'jsdom' },
  build: {
    rollupOptions: { output: { manualChunks: { flow: ['@xyflow/react'], charts: ['recharts'] } } },
  },
})

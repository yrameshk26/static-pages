import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// The production build can also be played offline by opening index.html directly.
export default defineConfig({
  build: { rollupOptions: { input: 'alpine.html' } },
  plugins: [viteSingleFile()],
})

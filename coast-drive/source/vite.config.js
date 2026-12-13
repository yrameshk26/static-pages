import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// The production build can also be played offline by opening index.html directly.
export default defineConfig({ plugins: [viteSingleFile()] })

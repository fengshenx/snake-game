import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 单文件产物：JS/CSS/素材全部内联，dist/index.html 可直接双击打开
export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    assetsInlineLimit: 1024 * 1024 * 1024,
    chunkSizeWarningLimit: 4096,
    cssCodeSplit: false,
  },
});

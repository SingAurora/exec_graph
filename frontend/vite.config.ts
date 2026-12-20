import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

const markdownChunkPackages = [
  'react-markdown',
  'remark-',
  'rehype-',
  'unified',
  'micromark',
  'mdast-',
  'hast-',
  'unist-',
  'vfile',
  'property-information',
  'comma-separated-tokens',
  'space-separated-tokens',
  'decode-named-character-reference',
  'character-entities',
  'html-url-attributes',
  'devlop',
]

function resolveManualChunk(id: string): string | undefined {
  if (!id.includes('/node_modules/')) return undefined
  if (id.includes('/node_modules/cytoscape/')) {
    return 'vendor-cytoscape'
  }
  if (
    id.includes('/node_modules/cytoscape-dagre/')
    || id.includes('/node_modules/dagre/')
    || id.includes('/node_modules/graphlib/')
    || id.includes('/node_modules/lodash/')
  ) {
    return 'vendor-dagre'
  }
  if (markdownChunkPackages.some((pkg) => id.includes('/node_modules/' + pkg))) {
    return 'vendor-markdown'
  }
  if (
    id.includes('/node_modules/radix-ui/')
    || id.includes('/node_modules/@radix-ui/')
    || id.includes('/node_modules/@floating-ui/')
  ) {
    return 'vendor-radix'
  }
  if (id.includes('/node_modules/lucide-react/')) {
    return 'vendor-icons'
  }
  if (id.includes('/node_modules/@tanstack/') || id.includes('/node_modules/zustand/')) {
    return 'vendor-query'
  }
  if (
    id.includes('/node_modules/react/')
    || id.includes('/node_modules/react-dom/')
    || id.includes('/node_modules/scheduler/')
  ) {
    return 'vendor-react'
  }
  return undefined
}

// Vite 的开发／构建配置；React 插件处理 JSX 与组件热更新，Tailwind 插件生成工具类样式。
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: resolveManualChunk,
      },
    },
  },
  server: {
    // 开发环境固定转发到本机 Go 后端；模型凭据与上游调用全部由后端管理。
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/mcp': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/robots.txt': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/sitemap.xml': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/g/': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/e/': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/p/': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/u/': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
    },
  },
})

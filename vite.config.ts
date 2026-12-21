import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/supabase/vite";

export default defineConfig(({ mode }) => {
  const buildVersion = process.env.VERCEL_GIT_COMMIT_SHA || process.env.COMMIT_SHA || process.env.VITE_BUILD_VERSION || `local-${Date.now()}`;

  return {
  server: {
    host: true,
    allowedHosts: [".manus.computer"],
    port: 8080,
    hmr: {
      host: process.env.VITE_HMR_HOST || undefined,
      port: process.env.VITE_HMR_PORT ? Number(process.env.VITE_HMR_PORT) : undefined,
      overlay: false,
    },
  },
  plugins: [
    {
      name: 'decode-build-version',
      transformIndexHtml(html: string) {
        return html.replaceAll('__DECODE_BUILD_VERSION__', buildVersion);
      },
    },
    {
      // Publica /version.json em cada build para conferir, em qualquer
      // hospedagem, qual commit do GitHub está no ar (ver docs/SYNC.md).
      name: 'decode-version-json',
      generateBundle(this: { emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void }) {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify({
            commit: buildVersion,
            branch: process.env.VERCEL_GIT_COMMIT_REF || '',
            environment: process.env.VERCEL_ENV || mode,
            builtAt: new Date().toISOString(),
          }, null, 2) + '\n',
        });
      },
    },
    react(),
    // The MCP bundler treats Windows drive paths as npm packages (npm:C:\\...).
    // Preserve the checked-in function locally; Linux deployments generate it.
    process.platform !== "win32" && mcpPlugin(),
    mode === "development" && componentTagger(),
    // Service worker de app-shell desativado de propósito: instalações antigas
    // serviam HTML/JS em cache e exibiam versões antigas do app. O arquivo
    // público /sw.js agora é um kill switch que limpa caches e se desregistra.
  ].filter(Boolean),
  define: {
    __APP_BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    __APP_COMMIT__: JSON.stringify(
      buildVersion,
    ),
    __APP_COMMIT_MESSAGE__: JSON.stringify(
      process.env.VERCEL_GIT_COMMIT_MESSAGE || "",
    ),
    __APP_ENVIRONMENT__: JSON.stringify(
      process.env.VERCEL_ENV || (mode === "production" ? "production" : "development"),
    ),
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        // Divisão segura do pacote: fornecedores estáveis em chunks próprios
        // (cache melhor entre deploys), sem mudar comportamento. Linguagens
        // do Shiki e telas lazy continuam divididas como já estavam.
        manualChunks(id: string) {
          if (id.includes('vite/preload-helper')) return 'vendor-utils';
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(clsx|tailwind-merge|class-variance-authority)\//.test(id)) return 'vendor-utils';
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'vendor-react';
          if (id.includes('node_modules/@supabase/')) return 'vendor-supabase';
          if (id.includes('node_modules/@tanstack/')) return 'vendor-query';
          if (/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'vendor-motion';
          if (id.includes('node_modules/@radix-ui/')) return 'vendor-radix';
          if (/node_modules\/(recharts|d3-[^/]+|victory-vendor)\//.test(id)) return 'vendor-charts';
          if (id.includes('node_modules/jspdf/')) return 'vendor-jspdf';
          if (/node_modules\/(html2canvas|canvg)\//.test(id)) return 'vendor-html2canvas';
          if (/node_modules\/(@tiptap|prosemirror-[^/]+)\//.test(id)) return 'vendor-editor';
          if (/node_modules\/(katex|marked|dompurify)\//.test(id)) return 'vendor-markdown';
          return undefined;
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  };
});

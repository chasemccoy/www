import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import vue from "@astrojs/vue";
import rehypeSlug from "rehype-slug";
import rehypeFigure from "./src/plugins/rehype-figure.js";
import rehypeYouTube from "./src/plugins/rehype-youtube.js";
import rehypeTwitter from "./src/plugins/rehype-twitter.js";
import remarkHighlight from "./src/plugins/remark-highlight.js";

export default defineConfig({
  site: "https://chsmc.org",
  integrations: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.includes("-"),
        },
      },
    }),
  ],
  server: {
    port: 1995,
  },
  build: {
    inlineStylesheets: "always",
  },
  devToolbar: {
    enabled: false,
  },
  markdown: {
    syntaxHighlight: "prism",
    processor: unified({
      remarkPlugins: [remarkHighlight],
      rehypePlugins: [rehypeSlug, rehypeFigure, rehypeYouTube, rehypeTwitter],
      remarkRehype: {
        allowDangerousHtml: true,
      },
    }),
  },
  experimental: {
    contentIntellisense: true,
  },
});

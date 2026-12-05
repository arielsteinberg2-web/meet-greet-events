import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://meetandgreet.events',
  output: 'static',
  trailingSlash: 'always',
  compressHTML: true,
  build: {
    inlineStylesheets: 'never',
  },
});

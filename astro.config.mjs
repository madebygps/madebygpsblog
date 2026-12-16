import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  site: 'https://madebygps.com',
  redirects: {
    '/links': { status: 301, destination: '/' },
    '/read': { status: 301, destination: '/reading/' }
  },
  markdown: {
    shikiConfig: {
      theme: 'github-light',
      wrap: true
    }
  }
});

import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  site: 'https://madebygps.com',
  redirects: {
    '/links': { status: 301, destination: '/' },
    '/about': { status: 301, destination: '/' },
    '/read': { status: 301, destination: '/reading/' },
    '/blog': { status: 301, destination: '/writing/' },
    '/blog/[id]': { status: 301, destination: '/writing/[id]' },
    '/blog/tags/[tag]': { status: 301, destination: '/writing/tags/[tag]' }
  },
  markdown: {
    shikiConfig: {
      theme: 'github-light',
      wrap: true
    }
  }
});

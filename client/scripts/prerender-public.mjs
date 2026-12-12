import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const clientRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputRoot = path.join(clientRoot, 'dist');
const template = await readFile(path.join(outputRoot, 'index.html'), 'utf8');
const vite = await createServer({
  configFile: path.join(clientRoot, 'vite.config.ts'),
  root: clientRoot,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error'
});

function withHeadMetadata(html, route, seo) {
  const page = seo.getPageSeo(route);
  const canonicalUrl = route === 'not-found' ? null : `https://vitaldiary.app${page.path}`;
  const replacements = [
    [/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.title)}</title>`],
    [/<meta name="description"[^>]*>/i, `<meta name="description" content="${escapeHtml(page.description)}" />`],
    [/<meta name="robots"[^>]*>/i, `<meta name="robots" content="${page.robots}" />`],
    [/<meta property="og:title"[^>]*>/i, `<meta property="og:title" content="${escapeHtml(page.title)}" />`],
    [/<meta property="og:description"[^>]*>/i, `<meta property="og:description" content="${escapeHtml(page.description)}" />`],
    [/<meta name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${escapeHtml(page.title)}" />`],
    [/<meta name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${escapeHtml(page.description)}" />`]
  ];

  for (const [pattern, replacement] of replacements) {
    html = html.replace(pattern, replacement);
  }

  if (canonicalUrl) {
    html = html.replace(/<link rel="canonical"[^>]*>/i, `<link rel="canonical" href="${canonicalUrl}" />`);
    html = html.replace(/<meta property="og:url"[^>]*>/i, `<meta property="og:url" content="${canonicalUrl}" />`);
  } else {
    html = html
      .replace(/<link rel="canonical"[^>]*>/i, '')
      .replace(/<meta property="og:url"[^>]*>/i, '');
  }

  const jsonLd = JSON.stringify(seo.createStructuredData(route)).replace(/</g, '\\u003c');
  html = html.replace(
    /<script id="seo-structured-data" type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script id="seo-structured-data" type="application/ld+json">${jsonLd}</script>`
  );
  return html;
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

try {
  const { PublicSite } = await vite.ssrLoadModule('/src/site/PublicSite.tsx');
  const seo = await vite.ssrLoadModule('/src/site/seo.ts');

  for (const route of seo.INDEXABLE_PUBLIC_ROUTES) {
    const markup = renderToStaticMarkup(React.createElement(PublicSite, {
      route,
      user: null,
      theme: 'dark',
      onToggleTheme: () => {}
    }));
    let html = withHeadMetadata(template, route, seo);
    html = html.replace('<div id="root"></div>', `<div id="root">${markup}</div>`);

    const relativePath = route === 'home' ? 'index.html' : `${seo.getPageSeo(route).path.slice(1)}index.html`;
    const destination = path.join(outputRoot, relativePath);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, html);
  }

  const notFoundMarkup = renderToStaticMarkup(React.createElement(PublicSite, {
    route: 'not-found',
    user: null,
    theme: 'dark',
    onToggleTheme: () => {}
  }));
  let notFoundHtml = withHeadMetadata(template, 'not-found', seo);
  notFoundHtml = notFoundHtml.replace('<div id="root"></div>', `<div id="root">${notFoundMarkup}</div>`);
  await writeFile(path.join(outputRoot, '404.html'), notFoundHtml);
} finally {
  await vite.close();
}

// Cloudflare Pages Edge Function — /blog?post=<slug>
// Intercepts article requests and serves SSR HTML for SEO.
// Falls through to static blog.html for the index (no ?post param).

const EMBED_ID = '4e566dce-d375-42a8-a14f-133d48961b8f';
const SORO_API = `https://app.trysoro.com/api/embed/${EMBED_ID}/article/`;

// Pass a request through to the static blog.html shell, but tell search engines
// not to index it. Used for slugs we have no article data for yet (e.g. a brand-new
// Soro post): visitors still get the article via Soro's client-side embed, while Google
// no longer sees an empty "Loading article…" page at a 200 status (a soft 404).
async function passNoindex(request, env) {
  const r = await env.ASSETS.fetch(request);
  const out = new Response(r.body, r);
  out.headers.set('X-Robots-Tag', 'noindex, follow');
  return out;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const slug = url.searchParams.get('post');

  // No slug — pass through to static blog.html
  if (!slug) return env.ASSETS.fetch(request);

  // Load article metadata
  let articles;
  try {
    const metaResp = await env.ASSETS.fetch(
      new Request(new URL('/data/articles.json', url))
    );
    articles = await metaResp.json();
  } catch {
    return passNoindex(request, env);
  }

  const article = articles[slug];
  if (!article) return passNoindex(request, env);

  // Fetch rendered article HTML from Soro public API (one retry: a single failed
  // fetch at crawl time used to produce a thin page that Google judged a soft 404)
  let articleHTML = '';
  for (let attempt = 0; attempt < 2 && !articleHTML; attempt++) {
    try {
      const soroResp = await fetch(`${SORO_API}${article.uuid}`, {
        headers: { 'Accept': 'application/json' },
      });
      if (soroResp.ok) {
        const soroData = await soroResp.json();
        articleHTML = soroData.content || '';
      }
    } catch {
      // try again, then degrade — page still loads and Soro's script hydrates client-side
    }
  }

  const esc = (s) => String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const title = esc(article.title);
  const desc  = esc(article.description);
  const img   = article.image || '';
  const canon = `https://ichigo.studio/blog?post=${encodeURIComponent(slug)}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} | ICHIGO Studio</title>
  <meta name="description" content="${desc}" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  ${img ? `<meta property="og:image" content="${img}" />` : ''}
  <meta property="og:url" content="${canon}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="ICHIGO Studio" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${desc}" />
  ${img ? `<meta name="twitter:image" content="${img}" />` : ''}
  <link rel="canonical" href="${canon}" />
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": "${title}",
    "description": "${desc}",
    ${img ? `"image": "${img}",` : ''}
    "url": "${canon}",
    "publisher": {
      "@type": "Organization",
      "name": "ICHIGO Studio",
      "url": "https://ichigo.studio"
    }
  }
  </script>

  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300;1,400&family=DM+Sans:wght@300;400&family=Noto+Serif+JP:wght@200;300&display=swap" rel="stylesheet" />

  <style>
    :root {
      --ink:         #0e0c0c;
      --off-white:   #f7f4f0;
      --warm-white:  #fdfbf8;
      --blush:       #e8a2ad;
      --blush-light: #f3d5da;
      --muted:       #8a8480;
      --border:      rgba(14,12,12,0.10);
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      background: var(--warm-white); color: var(--ink);
      font-family: 'DM Sans', sans-serif; font-weight: 300;
      overflow-x: hidden;
    }
    body::before {
      content: ''; position: fixed; inset: 0;
      background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.03'/%3E%3C/svg%3E");
      pointer-events: none; z-index: 0; opacity: 0.4;
    }

    /* NAV */
    nav {
      position: fixed; top: 0; left: 0; right: 0; z-index: 100;
      display: flex; align-items: center; justify-content: space-between;
      padding: 28px 56px;
      background: rgba(253,251,248,0.88);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
    }
    .nav-links { display: flex; gap: 40px; list-style: none; }
    .nav-links a {
      font-size: 0.72rem; letter-spacing: 0.18em; text-transform: uppercase;
      color: var(--ink); text-decoration: none; opacity: 0.55;
      transition: opacity 0.2s; font-family: 'DM Sans', sans-serif; font-weight: 400;
    }
    .nav-links a:hover { opacity: 1; }
    .nav-links a.active { opacity: 1; color: var(--blush); }
    .nav-item { position: relative; }
    .nav-item:hover .nav-dropdown { opacity: 1; pointer-events: all; transform: translateX(-50%) translateY(0); }
    .nav-dropdown {
      position: absolute; top: calc(100% + 16px); left: 50%;
      transform: translateX(-50%) translateY(6px);
      background: var(--warm-white); border: 1px solid var(--border);
      min-width: 180px; display: flex; flex-direction: column;
      opacity: 0; pointer-events: none;
      transition: opacity 0.2s ease, transform 0.2s ease; z-index: 200;
    }
    .nav-dropdown a {
      font-size: 0.68rem; letter-spacing: 0.15em; text-transform: uppercase;
      color: var(--ink); text-decoration: none; padding: 12px 18px;
      border-bottom: 1px solid var(--border); opacity: 0.6;
      transition: opacity 0.15s, background 0.15s; display: block;
      font-family: 'DM Sans', sans-serif; font-weight: 400;
    }
    .nav-dropdown a:last-child { border-bottom: none; }
    .nav-dropdown a:hover { opacity: 1; background: var(--off-white); }

    /* ARTICLE HERO */
    .article-hero {
      min-height: 42vh;
      padding: 148px 56px 72px;
      border-bottom: 1px solid var(--border);
      position: relative; overflow: hidden;
      display: flex; flex-direction: column; justify-content: flex-end;
    }
    .article-hero-inner { position: relative; z-index: 1; max-width: 720px; }
    .article-eyebrow {
      display: inline-flex; align-items: center; gap: 12px;
      font-size: 0.62rem; letter-spacing: 0.35em; text-transform: uppercase;
      font-family: 'DM Sans', sans-serif; font-weight: 400;
      color: var(--blush); margin-bottom: 24px;
    }
    .article-eyebrow::before { content: ''; display: block; width: 32px; height: 1px; background: var(--blush); }
    .article-title {
      font-family: 'Cormorant Garamond', serif;
      font-size: clamp(2.2rem, 4.5vw, 5rem);
      font-weight: 300; line-height: 1.0;
      letter-spacing: -0.02em; color: var(--ink);
      margin-bottom: 24px;
    }
    .article-desc {
      font-size: 0.9rem; line-height: 1.9; color: var(--muted); max-width: 560px;
    }

    /* ARTICLE BODY */
    .article-body {
      padding: 72px 56px 100px;
      max-width: 820px;
      margin: 0 auto;
      position: relative; z-index: 2;
    }

    /* SORO CONTENT STYLES */
    .article-body h1, .article-body h2, .article-body h3,
    #soro-blog h1, #soro-blog h2, #soro-blog h3 {
      font-family: 'Cormorant Garamond', serif;
      font-weight: 300; color: var(--ink); line-height: 1.15;
      margin: 2em 0 0.75em;
    }
    #soro-blog h1 { font-size: clamp(1.8rem, 3vw, 2.8rem); }
    #soro-blog h2 { font-size: clamp(1.4rem, 2.4vw, 2rem); }
    #soro-blog h3 { font-size: 1.2rem; }
    #soro-blog p  { font-size: 0.95rem; line-height: 1.9; color: var(--ink); margin-bottom: 1.4em; }
    #soro-blog ul, #soro-blog ol { padding-left: 1.6em; margin-bottom: 1.4em; }
    #soro-blog li { font-size: 0.95rem; line-height: 1.8; color: var(--ink); margin-bottom: 0.4em; }
    #soro-blog img { max-width: 100%; height: auto; margin: 2em 0; }
    #soro-blog a { color: var(--blush); text-decoration: underline; }
    #soro-blog blockquote {
      border-left: 2px solid var(--blush); margin: 2em 0;
      padding: 0.5em 0 0.5em 1.5em;
      font-family: 'Cormorant Garamond', serif; font-style: italic;
      font-size: 1.1rem; color: var(--muted);
    }
    #soro-blog hr { border: none; border-top: 1px solid var(--border); margin: 2.5em 0; }

    /* Back link */
    .back-link {
      display: inline-flex; align-items: center; gap: 10px;
      font-size: 0.65rem; letter-spacing: 0.22em; text-transform: uppercase;
      font-family: 'DM Sans', sans-serif; color: var(--muted);
      text-decoration: none; margin-bottom: 48px;
      transition: color 0.2s;
    }
    .back-link:hover { color: var(--blush); }
    .back-link::before { content: '←'; font-size: 0.8rem; }

    /* FOOTER */
    footer.site-footer {
      padding: 28px 56px;
      border-top: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between;
      background: var(--ink); color: rgba(247,244,240,0.3);
      position: relative; z-index: 2;
    }
    .footer-copy { font-size: 0.65rem; letter-spacing: 0.15em; font-family: 'DM Sans', sans-serif; }
    .footer-logo-text {
      font-family: 'Cormorant Garamond', serif;
      font-size: 0.85rem; letter-spacing: 0.25em;
      color: rgba(247,244,240,0.4); text-decoration: none;
    }
    .footer-logo-text span { color: var(--blush); }

    /* RESPONSIVE */
    @media (max-width: 900px) {
      nav { padding: 22px 28px; }
      .nav-links { display: none; }
      .article-hero { padding: 110px 28px 56px; }
      .article-body { padding: 48px 28px 72px; }
      footer.site-footer { padding: 22px 28px; }
    }
  </style>
</head>
<body>
  <nav>
    <a href="/studio.html"><img src="/BG removed logo.png" alt="ICHIGO Studio" style="height:38px;display:block;" /></a>
    <ul class="nav-links">
      <li class="nav-item">
        <a href="/ichigo-method.html">The Method</a>
        <div class="nav-dropdown">
          <a href="/ichigo-method.html">The ICHIGO Method</a>
          <a href="/work.html">Selected Work</a>
          <a href="/blog.html" class="active">Work Blog</a>
        </div>
      </li>
      <li class="nav-item">
        <a href="/studio.html#about">About</a>
        <div class="nav-dropdown">
          <a href="/about.html">About the Studio</a>
          <a href="/founder.html">About the Founder</a>
        </div>
      </li>
      <li><a href="/links.html">Contact</a></li>
    </ul>
  </nav>

  <section class="article-hero">
    <div class="article-hero-inner">
      <span class="article-eyebrow">Work Blog</span>
      <h1 class="article-title">${title}</h1>
      <p class="article-desc">${desc}</p>
    </div>
  </section>

  <main class="article-body">
    <a href="/blog.html" class="back-link">All articles</a>
    <div id="soro-blog">${articleHTML}</div>
  </main>

  <footer class="site-footer">
    <span class="footer-copy">© 2026 ICHIGO Studio. All rights reserved.</span>
    <a href="/index.html" class="footer-logo-text">ICHIGO <span>Studio</span></a>
  </footer>

  <script src="https://app.trysoro.com/api/embed/${EMBED_ID}" defer></script>
</body>
</html>`;

  // If Soro still returned no article body, answer 503 (temporary) instead of 200: Google
  // keeps the URL and retries later, visitors still see the page (Soro's script fills it in),
  // and the thin page is never cached.
  const hasBody = articleHTML.replace(/<[^>]+>/g, '').trim().length > 200;
  const headers = {
    'Content-Type': 'text/html;charset=UTF-8',
    'Cache-Control': hasBody ? 'public, max-age=3600, stale-while-revalidate=86400' : 'no-store',
  };
  if (!hasBody) headers['Retry-After'] = '3600';
  return new Response(html, { status: hasBody ? 200 : 503, headers });
}

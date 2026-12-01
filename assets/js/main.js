/* Humayun Saghir · Portfolio
   - Live stats from data/stats.json (refreshed daily by GitHub Actions)
   - Pixel background, scroll reveals, active nav, card carousel, copy email */

(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = (iso) => { const d = new Date(iso); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k === 'style') node.style.cssText = v;
      else node.setAttribute(k, v);
    }
    for (const c of children) if (c != null) node.append(c);
    return node;
  }
  function arrowIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ic sm');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-arrow');
    svg.append(use);
    return svg;
  }

  /* ---------- Year ---------- */
  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();

  /* ---------- Copy email ---------- */
  $$('[data-copy]').forEach((btn) => {
    const label = $('.copy-label', btn);
    const use = $('use', btn);
    const original = label.textContent;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        label.textContent = 'Copied to clipboard';
        use.setAttribute('href', '#i-check');
      } catch {
        window.location.href = `mailto:${btn.dataset.copy}`;
        return;
      }
      setTimeout(() => { label.textContent = original; use.setAttribute('href', '#i-copy'); }, 1800);
    });
  });

  /* ---------- Pixel grid background ---------- */
  function drawPixels(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    const size = width < 600 ? 18 : 24;
    const gap = 3;
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < height; y += size + gap) {
      for (let x = 0; x < width; x += size + gap) {
        const r = rand();
        // About 1 in 12 squares use GitHub's contribution greens, the rest stay grey.
        if (r > 0.985) ctx.fillStyle = 'rgba(57,211,83,0.42)';       // brightest green
        else if (r > 0.965) ctx.fillStyle = 'rgba(38,166,65,0.34)';
        else if (r > 0.94) ctx.fillStyle = 'rgba(0,109,50,0.42)';
        else if (r > 0.915) ctx.fillStyle = 'rgba(14,68,41,0.6)';    // darkest green
        else ctx.fillStyle = `rgba(255,255,255,${r > 0.84 ? 0.05 : 0.022})`;
        ctx.fillRect(x, y, size, size);
      }
    }
  }
  const canvases = $$('canvas.pixels');
  const redraw = () => canvases.forEach(drawPixels);
  redraw();
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(redraw, 150); });

  /* Stagger order for the tool icons */
  $$('.tools li').forEach((li, i) => li.style.setProperty('--i', i));

  /* ---------- Reveal on scroll ---------- */
  const revealEls = $$('.reveal');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach((e) => e.classList.add('in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach((e) => io.observe(e));
  }

  /* ---------- Active nav link ---------- */
  const navLinks = $$('.nav-link');
  const sections = navLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window) {
    const navIo = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${entry.target.id}`));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((s) => navIo.observe(s));
  }

  /* ---------- Card carousel ---------- */
  const track = $('.track');
  if (track) {
    const slides = $$('.slide', track);
    const dotsWrap = $('.carousel-dots');
    const dots = slides.map((_, i) => {
      const b = el('button', { type: 'button', role: 'tab', 'aria-label': `Card ${i + 1} of ${slides.length}` });
      b.addEventListener('click', () => goTo(i));
      dotsWrap.append(b);
      return b;
    });
    const step = () => slides[1] ? slides[1].offsetLeft - slides[0].offsetLeft : track.clientWidth;
    const current = () => Math.round(track.scrollLeft / step());
    function goTo(i) {
      const idx = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: idx * step(), behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    function update() {
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
      const i = atEnd ? slides.length - 1 : current();
      dots.forEach((d, n) => d.setAttribute('aria-selected', String(n === i)));
      const [prev, next] = $$('.carousel-ctrl button');
      if (prev) prev.disabled = track.scrollLeft <= 4;
      if (next) next.disabled = atEnd;
    }
    $$('.carousel-ctrl button').forEach((b) => b.addEventListener('click', () => goTo(current() + Number(b.dataset.dir))));
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); goTo(current() + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(current() - 1); }
    });
    track.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ---------- Live stats ---------- */
  const LANG_COLORS = {
    JavaScript: '#f1e05a', TypeScript: '#3178c6', 'C++': '#f34b7d', C: '#555555', 'C#': '#178600', Java: '#b07219',
    Python: '#3572A5', EJS: '#a91e50', HTML: '#e34c26', CSS: '#663399', Shell: '#89e051',
    Dart: '#00B4AB', Swift: '#F05138', Dockerfile: '#384d54', SCSS: '#c6538c', Go: '#00ADD8', PHP: '#4F5D95',
  };

  function setStat(key, value) {
    if (value == null) return;
    $$(`[data-stat="${key}"]`).forEach((n) => { n.textContent = fmt(value); });
  }

  function hbars(list, items, max) {
    list.replaceChildren(...items.map(({ label, value, color }) => {
      const pct = Math.max(3, Math.round((value / max) * 100));
      const bar = el('span', { class: 'bar' }, el('i', { style: `--w:0%;${color ? `background:${color}` : ''}` }));
      requestAnimationFrame(() => setTimeout(() => { bar.firstChild.style.setProperty('--w', `${pct}%`); }, 60));
      return el('li', {}, el('b', {}, label), el('span', {}, fmt(value)), bar);
    }));
  }

  function renderLeetCode(lc) {
    const { solved, totals } = lc;
    setStat('lc-total', solved.all);
    for (const d of ['easy', 'medium', 'hard']) {
      setStat(`lc-${d}`, solved[d]);
      setStat(`lc-${d}-total`, totals[d]);
      const meter = $(`[data-meter="${d}"]`);
      if (meter) setTimeout(() => { meter.style.width = `${Math.max(1.5, (solved[d] / totals[d]) * 100)}%`; }, 200);
    }

    // Ring: the whole circle is everything solved, split by difficulty.
    const C = 2 * Math.PI * 52;
    const gap = 2.5;
    let offset = 0;
    for (const d of ['easy', 'medium', 'hard']) {
      const seg = $(`.ring .${d}`);
      if (!seg) continue;
      const len = Math.max(0, (solved[d] / solved.all) * C - gap);
      const start = offset;
      setTimeout(() => {
        seg.style.strokeDasharray = `${len} ${C}`;
        seg.style.strokeDashoffset = String(-start);
      }, 250);
      offset += len + gap;
    }

    const topics = $('[data-fill="lc-topics"]');
    if (topics && lc.topics?.length) {
      const top = lc.topics.slice(0, 7);
      hbars(topics, top.map((t) => ({ label: t.name, value: t.solved })), top[0].solved);
    }
    const langs = $('[data-fill="lc-langs"]');
    if (langs && lc.languages?.length) {
      const top = lc.languages.slice(0, 5);
      hbars(langs, top.map((l) => ({ label: l.name, value: l.solved, color: LANG_COLORS[l.name] })), top[0].solved);
    }
    const mini = $('[data-fill="lc-topics-mini"]');
    if (mini && lc.topics?.length) {
      mini.replaceChildren(...lc.topics.slice(0, 5).map((t) => el('li', {}, el('span', {}, t.name), el('b', {}, String(t.solved)))));
    }
  }

  function renderGitHub(gh) {
    setStat('gh-repos', gh.publicRepos);
    const c = gh.contributions;
    if (c?.weeks?.length) {
      setStat('gh-total', c.total);
      const short = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
      const range = (st) => (st?.days ? `${short(st.start)} – ${short(st.end)}` : 'No active streak');
      const fill = (key, text) => $$(`[data-fill="${key}"]`).forEach((n) => { n.textContent = text; });
      if (c.since) {
        const d = new Date(`${c.since}T00:00:00Z`);
        fill('gh-since', `${['January','February','March','April','May','June','July','August','September','October','November','December'][d.getUTCMonth()]} ${d.getUTCFullYear()}`);
        fill('gh-total-range', `${short(c.since)}, ${d.getUTCFullYear()} – Present`);
      }
      if (c.currentStreak) { setStat('gh-current', c.currentStreak.days); fill('gh-current-range', range(c.currentStreak)); }
      if (c.longestStreak) { setStat('gh-longest', c.longestStreak.days); fill('gh-longest-range', range(c.longestStreak)); }
      const map = $('.heatmap');
      const cells = [];
      const first = gh.contributions.weeks[0][0];
      if (first) {
        const weekday = new Date(`${first[0]}T00:00:00Z`).getUTCDay();
        for (let i = 0; i < weekday; i++) cells.push(el('i', { style: 'visibility:hidden' }));
      }
      for (const week of gh.contributions.weeks) {
        for (const [date, count, level] of week) {
          const label = `${count === 0 ? 'No' : count} contribution${count === 1 ? '' : 's'} on ${fmtDate(`${date}T00:00:00Z`)}`;
          cells.push(el('i', { class: `l${level}`, title: label }));
        }
      }
      map.replaceChildren(...cells);
      const scroller = $('.heat-scroll');
      if (scroller) scroller.scrollLeft = scroller.scrollWidth;
    } else {
      $$('[data-hide-empty="contrib"]').forEach((n) => { n.hidden = true; });
    }

    const bar = $('[data-fill="gh-lang-bar"]');
    const legend = $('[data-fill="gh-lang-legend"]');
    if (bar && legend && gh.languageShare?.length) {
      const langs = gh.languageShare;
      bar.replaceChildren(...langs.filter((l) => l.percent >= 0.3).map((l) => el('i', { style: `width:${l.percent}%;background:${LANG_COLORS[l.name] || '#888'}`, title: `${l.name} ${l.percent}%` })));
      legend.replaceChildren(...langs.slice(0, 10).map((l) => el('li', { style: `--lc:${LANG_COLORS[l.name] || '#888'}` }, l.name, el('b', {}, `${l.percent.toFixed(2)}%`))));
    }

    const grid = $('[data-fill="gh-repos-grid"]');
    if (grid && gh.more?.length) {
      grid.replaceChildren(...gh.more.map((r, i) => {
        const updated = r.updated ? (() => { const d = new Date(r.updated); return `Updated ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; })() : null;
        const card = el('a', { class: 'tile repo', href: r.url, target: '_blank', rel: 'noopener', style: `--i:${i}` },
          el('div', { class: 'repo-top' },
            el('span', { class: 'repo-tag' }, r.tag || 'Project'),
            el('span', { class: 'repo-go' }, arrowIcon())),
          el('h3', {}, r.name),
          el('p', {}, r.description || 'Source code on GitHub.'),
          el('div', { class: 'repo-foot' },
            r.language ? el('span', { class: 'lang', style: `--lc:${LANG_COLORS[r.language] || '#888'}` }, r.language) : el('span', { class: 'lang', style: '--lc:#6b6b72' }, 'Docs'),
            r.stars ? el('span', { class: 'stars' }, `★ ${r.stars}`) : null,
            updated ? el('span', { class: 'updated-at' }, updated) : null),
        );
        // Spotlight that follows the cursor
        card.addEventListener('pointermove', (e) => {
          const box = card.getBoundingClientRect();
          card.style.setProperty('--mx', `${e.clientX - box.left}px`);
          card.style.setProperty('--my', `${e.clientY - box.top}px`);
        });
        return card;
      }));
      // Cards rise in one after another when the grid scrolls into view
      if (reduceMotion || !('IntersectionObserver' in window)) grid.classList.add('in');
      else {
        const gio = new IntersectionObserver(([entry]) => {
          if (entry.isIntersecting) { grid.classList.add('in'); gio.disconnect(); }
        }, { threshold: 0.12 });
        gio.observe(grid);
      }
    }
  }

  function renderMedium(md) {
    const wrap = $('[data-fill="medium"]');
    if (!wrap || !md.articles?.length) return;
    wrap.replaceChildren(...md.articles.map((a) => el('a', { class: 'article tile', href: a.url, target: '_blank', rel: 'noopener' },
      el('span', { class: 'art-meta' }, `${fmtDate(`${a.date}T00:00:00Z`)} · ${a.readMinutes} min read`),
      el('h3', {}, a.title),
      el('p', {}, a.excerpt),
      el('span', { class: 'read' }, 'Read on Medium ', arrowIcon()),
    )));
  }

  fetch(`data/stats.json?t=${Date.now()}`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then((data) => {
      if (data.leetcode) renderLeetCode(data.leetcode);
      if (data.github) renderGitHub(data.github);
      if (data.medium) renderMedium(data.medium);
      const updated = $('[data-fill="updated"]');
      if (updated && data.updatedAt) {
        updated.textContent = `Stats updated ${fmtDate(data.updatedAt)}`;
      }
    })
    .catch(() => { /* static fallback values in the HTML stay in place */ });
})();

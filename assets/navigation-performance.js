(function () {
  const page = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  const nextPages = {
    index: ['quiz.html', 'explore.html', 'mine.html'],
    quiz: ['result.html'],
    result: ['explore.html', 'mine.html'],
    explore: ['mine.html', 'detail-climbing.html', 'detail-tennis.html'],
    mine: ['explore.html', 'create-interest.html', 'checkin-records.html'],
  };
  const warmed = new Set();
  const queue = [];
  let active = 0;
  let feedbackTimer;
  const limited = navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || '');

  function enqueue(url, isPage) {
    if (limited || warmed.has(url.href)) return;
    warmed.add(url.href);
    queue.push({ url, isPage });
    drain();
  }

  async function warm({ url, isPage }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url.href, { cache: 'force-cache', priority: 'low', signal: controller.signal });
      if (!response.ok) throw new Error('Preload unavailable');
      if (isPage) {
        const html = await response.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const assets = [...doc.querySelectorAll('img[src], script[src], link[rel="stylesheet"], link[as="font"]')]
          .map((element) => element.getAttribute('src') || element.getAttribute('href'));
        assets.push(...[...html.matchAll(/["'](assets\/[^"'<>\s]+)["']/g)].map((match) => match[1]));
        for (const src of assets) {
          const asset = new URL(src, url);
          if (asset.origin === location.origin) enqueue(asset, false);
        }
      } else {
        await response.arrayBuffer();
      }
    } catch {
      warmed.delete(url.href);
    } finally {
      clearTimeout(timer);
    }
  }

  function drain() {
    while (active < 2 && queue.length) {
      active += 1;
      warm(queue.shift()).finally(() => { active -= 1; drain(); });
    }
  }

  function targetPage(event) {
    const control = event.target.closest('a, button');
    if (!control || control.disabled || control.target === '_blank' || control.hasAttribute('download')) return null;
    const href = control.getAttribute('href') || control.getAttribute('onclick')?.match(/['"]([^'"]+\.html(?:\?[^'"]*)?)['"]/)?.[1];
    if (!href || !/\.html(?:\?|$)/.test(href)) return null;
    const url = new URL(href, location.href);
    return url.origin === location.origin ? url : null;
  }

  function resetFeedback() {
    document.body.removeAttribute('aria-busy');
    document.querySelector('.navigation-feedback')?.remove();
    clearTimeout(feedbackTimer);
  }

  for (const eventName of ['pointerover', 'focusin']) {
    document.addEventListener(eventName, (event) => {
      const url = targetPage(event);
      if (url) enqueue(url, true);
    });
  }
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!targetPage(event)) return;
    resetFeedback();
    document.body.setAttribute('aria-busy', 'true');
    const feedback = document.createElement('div');
    feedback.className = 'navigation-feedback';
    feedback.setAttribute('role', 'status');
    feedback.textContent = '正在打开…';
    feedback.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:1000;padding:6px 12px;border-radius:20px;background:#100f0f;color:#fff;font:13px/1.5 system-ui,sans-serif;pointer-events:none;';
    document.body.appendChild(feedback);
    feedbackTimer = setTimeout(resetFeedback, 8000);
  });
  window.addEventListener('pageshow', resetFeedback);

  const start = () => {
    const schedule = window.requestIdleCallback || ((callback) => setTimeout(callback, 0));
    schedule(() => {
      for (const href of nextPages[page] || ['mine.html', 'explore.html']) enqueue(new URL(href, location.href), true);
    });
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
})();

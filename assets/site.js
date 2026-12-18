(() => {
  'use strict';

  const doc = document;
  const reduceMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  window.dataLayer = window.dataLayer || [];

  /**
   * Send a lightweight, vendor-agnostic event. It is forwarded to GA4 (gtag),
   * Google Tag Manager (dataLayer) and Plausible when those tools are present.
   */
  function trackEvent(name, params = {}) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, params);
    }
    if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event: name, ...params });
    }
    if (typeof window.plausible === 'function') {
      window.plausible(name, { props: params });
    }
  }

  // ── Scroll reveal (only when JavaScript is available) ──
  const revealEls = doc.querySelectorAll('.reveal');
  if (revealEls.length) {
    if (reduceMotion || !('IntersectionObserver' in window)) {
      revealEls.forEach((el) => el.classList.add('visible'));
    } else {
      const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

      revealEls.forEach((el) => revealObserver.observe(el));
    }
  }

  // ── Top nav background and sticky mobile CTA ──
  const nav = doc.getElementById('topNav');
  const stickyCta = doc.getElementById('stickyMobileCta');
  const stickyCloseBtn = doc.getElementById('stickyCloseBtn');
  let isStickyDismissed = false;

  try {
    isStickyDismissed = sessionStorage.getItem('reflectiq_sticky_dismissed') === 'true';
  } catch (_) {}

  const onScroll = () => {
    const scrollY = window.scrollY || window.pageYOffset || 0;
    if (nav) nav.classList.toggle('scrolled', scrollY > 30);
    if (stickyCta && !isStickyDismissed) {
      stickyCta.classList.toggle('visible', scrollY > 320);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (stickyCloseBtn && stickyCta) {
    stickyCloseBtn.addEventListener('click', () => {
      stickyCta.classList.remove('visible');
      isStickyDismissed = true;
      try {
        sessionStorage.setItem('reflectiq_sticky_dismissed', 'true');
      } catch (_) {}
    });
  }

  // ── Smooth scrolling for in-page anchors ──
  doc.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const targetId = link.getAttribute('href');
      if (!targetId || targetId === '#') return;
      const target = doc.querySelector(targetId);
      if (!target) return;

      event.preventDefault();
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      try {
        history.pushState(null, '', targetId);
      } catch (_) {}
    });
  });

  // ── Accessible FAQ accordion ──
  doc.querySelectorAll('.faq-question').forEach((button, index) => {
    const item = button.closest('.faq-item');
    const answer = item ? item.querySelector('.faq-answer') : null;

    if (answer && !answer.id) answer.id = `faq-answer-${index + 1}`;
    if (answer && !button.hasAttribute('aria-controls')) {
      button.setAttribute('aria-controls', answer.id);
    }

    button.addEventListener('click', () => {
      if (!item) return;
      const isOpen = item.classList.contains('active');

      doc.querySelectorAll('.faq-item').forEach((other) => {
        if (other === item) return;
        other.classList.remove('active');
        const otherButton = other.querySelector('.faq-question');
        if (otherButton) otherButton.setAttribute('aria-expanded', 'false');
      });

      item.classList.toggle('active', !isOpen);
      button.setAttribute('aria-expanded', String(!isOpen));

      if (!isOpen) {
        const question = button.querySelector('span');
        trackEvent('faq_open', {
          question: question ? question.textContent.trim() : '',
          page: window.location.pathname,
        });
      }
    });
  });

  // ── Internal guide click tracking ──
  doc.querySelectorAll('[data-track-guide]').forEach((link) => {
    link.addEventListener('click', () => {
      trackEvent('guide_click', {
        guide: link.getAttribute('data-track-guide') || 'unknown',
        destination: link.getAttribute('href') || '',
      });
    });
  });

  // ── App Store click tracking ──
  function trackAppStoreClick(link, location) {
    const timestamp = new Date().toISOString();
    const outboundUrl = link.href;
    let campaignToken = '';

    try {
      campaignToken = new URL(outboundUrl).searchParams.get('ct') || '';
    } catch (_) {}

    // Local fallback counters (no setup needed; inspect in DevTools console)
    try {
      const totalKey = 'reflectiq_app_store_clicks';
      const breakdownKey = 'reflectiq_app_store_breakdown';
      const total = parseInt(localStorage.getItem(totalKey) || '0', 10) + 1;
      localStorage.setItem(totalKey, total.toString());
      localStorage.setItem('reflectiq_last_download_click', timestamp);

      const breakdown = JSON.parse(localStorage.getItem(breakdownKey) || '{}');
      breakdown[location] = (breakdown[location] || 0) + 1;
      localStorage.setItem(breakdownKey, JSON.stringify(breakdown));

      console.info(`[ReflectIQ Analytics] App Store click: "${location}" (total: ${total})`);
    } catch (_) {}

    if (typeof window.gtag === 'function') {
      window.gtag('event', 'download_click', {
        event_category: 'engagement',
        event_label: location,
        button_location: location,
        campaign_token: campaignToken,
        outbound_url: outboundUrl,
      });
    }

    if (typeof window.plausible === 'function') {
      window.plausible('DownloadClick', { props: { location, campaign_token: campaignToken } });
    }

    if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({
        event: 'app_store_download_click',
        buttonLocation: location,
        campaignToken: campaignToken,
        outboundUrl: outboundUrl,
        timestamp,
      });
    }
  }

  doc.querySelectorAll('a[href*="apps.apple.com"]').forEach((link) => {
    link.addEventListener('click', () => {
      const location = link.getAttribute('data-track-location') || 'unknown';
      trackAppStoreClick(link, location);
    });
  });
})();

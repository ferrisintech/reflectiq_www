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

  // ── Copy App Store link (desktop / sharing helper) ──
  const copyAppLinkBtn = doc.getElementById('copyAppLinkBtn');
  if (copyAppLinkBtn) {
    const appStoreUrl = 'https://apps.apple.com/us/app/reflectiq-sales-performance/id6803503736?ct=website_copy_link&mt=8';
    copyAppLinkBtn.addEventListener('click', async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(appStoreUrl);
        } else {
          const temp = doc.createElement('textarea');
          temp.value = appStoreUrl;
          temp.style.position = 'fixed';
          temp.style.opacity = '0';
          doc.body.appendChild(temp);
          temp.select();
          doc.execCommand('copy');
          doc.body.removeChild(temp);
        }
        const originalText = copyAppLinkBtn.textContent;
        copyAppLinkBtn.textContent = 'Copied App Store Link ✓';
        trackEvent('copy_app_store_link', { location: 'bottom_cta' });
        window.setTimeout(() => {
          copyAppLinkBtn.textContent = originalText;
        }, 2500);
      } catch (_) {
        copyAppLinkBtn.textContent = 'Link ready in address bar';
      }
    });
  }

  // ── Interactive 5-Second Demo (runs 100% locally in browser) ──
  const demoLogBtn = doc.getElementById('demoLogBtn');
  const demoResetBtn = doc.getElementById('demoResetBtn');
  const demoLogList = doc.getElementById('demoLogList');
  const demoWinRateEl = doc.getElementById('demoWinRate');
  const demoDecidedCountEl = doc.getElementById('demoDecidedCount');
  const demoBestChannelEl = doc.getElementById('demoBestChannel');
  const demoAvgConfidenceEl = doc.getElementById('demoAvgConfidence');
  const demoInsightTextEl = doc.getElementById('demoInsightText');
  const demoClientInput = doc.getElementById('demoClientInput');
  const demoConfidenceRange = doc.getElementById('demoConfidenceRange');
  const demoConfidenceValue = doc.getElementById('demoConfidenceValue');
  const demoTypeChips = doc.querySelectorAll('#demoTypeChips .demo-chip');
  const demoOutcomeChips = doc.querySelectorAll('#demoOutcomeChips .demo-chip');

  if (demoLogBtn && demoLogList && demoWinRateEl) {
    const initialEntries = () => ([
      { client: 'Northstar Ops', type: 'Call', outcome: 'won', confidence: 9 },
      { client: 'Vertex Labs', type: 'Demo', outcome: 'won', confidence: 8 },
      { client: 'Kite Systems', type: 'Email', outcome: 'lost', confidence: 5 },
    ]);

    const outcomeLabels = {
      won: 'Won',
      lost: 'Lost',
      'no-response': 'No Response',
      scheduled: 'Scheduled',
    };

    let entries = initialEntries();
    let selectedType = 'Call';
    let selectedOutcome = 'won';

    demoTypeChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        demoTypeChips.forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        selectedType = chip.getAttribute('data-type') || 'Call';
      });
    });

    demoOutcomeChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        demoOutcomeChips.forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        selectedOutcome = chip.getAttribute('data-outcome') || 'won';
      });
    });

    if (demoConfidenceRange && demoConfidenceValue) {
      demoConfidenceRange.addEventListener('input', () => {
        demoConfidenceValue.textContent = `${demoConfidenceRange.value} / 10`;
      });
    }

    function renderDemo() {
      const won = entries.filter((e) => e.outcome === 'won').length;
      const lost = entries.filter((e) => e.outcome === 'lost').length;
      const decided = won + lost;
      const winRate = decided > 0 ? Math.round((won / decided) * 100) : 0;

      demoWinRateEl.textContent = decided > 0 ? `${winRate}%` : '—';
      if (demoDecidedCountEl) {
        demoDecidedCountEl.textContent = decided > 0 ? `${won} of ${decided} won` : '0 decided';
      }

      const avgConf = entries.length
        ? (entries.reduce((sum, e) => sum + e.confidence, 0) / entries.length).toFixed(1)
        : '—';
      if (demoAvgConfidenceEl) demoAvgConfidenceEl.textContent = avgConf;

      const byChannel = {};
      entries.forEach((e) => {
        if (e.outcome !== 'won' && e.outcome !== 'lost') return;
        if (!byChannel[e.type]) byChannel[e.type] = { won: 0, total: 0 };
        byChannel[e.type].total += 1;
        if (e.outcome === 'won') byChannel[e.type].won += 1;
      });

      let bestChannel = '—';
      let bestRate = -1;
      Object.keys(byChannel).forEach((channel) => {
        const rate = byChannel[channel].won / byChannel[channel].total;
        if (rate > bestRate || (rate === bestRate && byChannel[channel].total > (byChannel[bestChannel]?.total || 0))) {
          bestRate = rate;
          bestChannel = channel;
        }
      });
      if (demoBestChannelEl) demoBestChannelEl.textContent = bestChannel;

      if (demoInsightTextEl) {
        if (bestChannel !== '—' && decided >= 2) {
          const pct = Math.round(bestRate * 100);
          demoInsightTextEl.textContent = `${bestChannel} leads at ${pct}% win rate (${byChannel[bestChannel].won}/${byChannel[bestChannel].total} decided). Average confidence across ${entries.length} logged calls is ${avgConf}/10.`;
        } else {
          demoInsightTextEl.textContent = 'Log a Won or Lost outcome to calculate your real win rate and strongest channel locally.';
        }
      }

      demoLogList.innerHTML = '';
      entries.slice(0, 6).forEach((entry) => {
        const row = doc.createElement('div');
        row.className = 'demo-log-item';

        const left = doc.createElement('div');
        const title = doc.createElement('strong');
        title.textContent = entry.client;
        const meta = doc.createElement('div');
        meta.className = 'demo-log-meta';
        meta.textContent = `${entry.type} · Confidence ${entry.confidence}/10`;
        left.appendChild(title);
        left.appendChild(meta);

        const badge = doc.createElement('span');
        badge.className = `demo-outcome-tag ${entry.outcome}`;
        badge.textContent = outcomeLabels[entry.outcome] || entry.outcome;

        row.appendChild(left);
        row.appendChild(badge);
        demoLogList.appendChild(row);
      });
    }

    demoLogBtn.addEventListener('click', () => {
      const rawName = demoClientInput ? demoClientInput.value.trim() : '';
      const confidence = demoConfidenceRange ? parseInt(demoConfidenceRange.value, 10) : 8;
      const client = rawName || `${selectedType} #${entries.length + 1}`;

      entries.unshift({
        client,
        type: selectedType,
        outcome: selectedOutcome,
        confidence,
      });

      if (demoClientInput) demoClientInput.value = '';
      renderDemo();
      trackEvent('demo_interaction_logged', {
        type: selectedType,
        outcome: selectedOutcome,
        confidence,
        total_entries: entries.length,
      });
    });

    if (demoResetBtn) {
      demoResetBtn.addEventListener('click', () => {
        entries = initialEntries();
        renderDemo();
      });
    }

    renderDemo();
  }
})();

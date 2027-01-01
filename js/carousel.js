/* ═══════════════════════════════════════════════════════════════
   carousel.js — a circular, drag-able 3D coverflow of six memories.
   Pure CSS transforms driven by a few lines of vanilla JS.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const NY = (window.NYMonali = window.NYMonali || {});
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mod = (n, m) => ((n % m) + m) % m;

  NY.initCarousel = function initCarousel(options) {
    options = options || {};
    const root = document.getElementById('carousel');
    const stage = document.getElementById('carouselStage');
    if (!root || !stage) return null;
    const cards = Array.from(stage.querySelectorAll('.memory-card'));
    const n = cards.length;
    if (!n) return null;

    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    const dotsWrap = document.getElementById('carouselDots');
    const frameCurrent = document.getElementById('frameCurrent');
    const live = document.getElementById('carouselLive');
    const autoEl = root.querySelector('.carousel__auto');
    const autoTextNode = autoEl ? Array.from(autoEl.childNodes).find(node => node.nodeType === 3 && node.textContent.trim()) : null;

    let active = 0;
    let externalPaused = false;
    let hoverPaused = false;
    let keyboardFocus = false;
    let dragging = false;
    let suppressClickUntil = 0;
    let autoElapsed = 0;
    let lastTick = performance.now();
    const AUTO_MS = 4800;

    /* Build dots */
    const dots = [];
    if (dotsWrap) {
      dotsWrap.innerHTML = '';
      cards.forEach((card, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'carousel__dot';
        const title = (card.getAttribute('aria-label') || '').split(': ').slice(1).join(': ') || `Frame ${i + 1}`;
        dot.setAttribute('aria-label', `Show frame ${i + 1} of ${n}: ${title}`);
        dot.addEventListener('click', () => goTo(i, { manual: true, source: 'dot' }));
        dotsWrap.appendChild(dot);
        dots.push(dot);
      });
    }

    /* Continuous layout: activeFloat lets a drag pull cards smoothly. */
    function layout(activeFloat) {
      cards.forEach((card, i) => {
        let d = i - activeFloat;
        d = ((d + n / 2) % n + n) % n - n / 2; // range [-3, 3)
        const ad = Math.abs(d);
        const sign = d < 0 ? -1 : 1;

        const x = ad <= 1 ? 70 * ad : 70 + (ad - 1) * 56 + (ad > 2 ? (ad - 2) * 14 : 0);
        const z = ad <= 1 ? 86 - 170 * ad : -84 - 140 * (ad - 1);
        const ry = -sign * (ad <= 1 ? 34 * ad : 34 + (ad - 1) * 12);
        const s = ad <= 1 ? 1 - 0.15 * ad : 0.85 - 0.13 * (ad - 1);
        const op = ad <= 1 ? 1 - 0.32 * ad : Math.max(0, 0.68 - 0.4 * (ad - 1));
        const b = ad <= 1 ? 1 - 0.25 * ad : Math.max(0.3, 0.75 - 0.22 * (ad - 1));
        const blur = ad <= 1 ? 0.55 * ad : 0.55 + 0.95 * (ad - 1);
        const zi = Math.round(100 - ad * 12);

        card.style.setProperty('--x', x.toFixed(2) + '%');
        card.style.setProperty('--z', z.toFixed(1) + 'px');
        card.style.setProperty('--ry', ry.toFixed(2) + 'deg');
        card.style.setProperty('--s', s.toFixed(3));
        card.style.setProperty('--op', op.toFixed(3));
        card.style.setProperty('--b', b.toFixed(3));
        card.style.setProperty('--blur', blur.toFixed(2) + 'px');
        card.style.setProperty('--zi', String(zi));

        const hidden = ad > 2.55;
        card.style.pointerEvents = hidden ? 'none' : '';
        card.tabIndex = hidden ? -1 : 0;
        if (hidden) card.setAttribute('aria-hidden', 'true');
        else card.removeAttribute('aria-hidden');
      });
    }

    function updateUI(opts) {
      opts = opts || {};
      cards.forEach((card, i) => {
        const isActive = i === active;
        card.classList.toggle('is-active', isActive);
        if (isActive) card.setAttribute('aria-current', 'true');
        else card.removeAttribute('aria-current');
      });
      dots.forEach((dot, i) => {
        const isActive = i === active;
        dot.classList.toggle('is-active', isActive);
        if (isActive) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
      if (frameCurrent) frameCurrent.textContent = String(active + 1).padStart(2, '0');
      if (live && opts.manual && cards[active]) {
        const title = (cards[active].getAttribute('aria-label') || '').split(': ').slice(1).join(': ') || '';
        live.textContent = `Frame ${active + 1} of ${n}: ${title}`;
      }
    }

    function goTo(index, opts) {
      opts = opts || {};
      const next = mod(Math.round(index), n);
      active = next;
      autoElapsed = 0;
      dragging = false;
      root.classList.remove('is-dragging');
      layout(active);
      updateUI(opts);
      if (typeof options.onChange === 'function') options.onChange(active);
    }

    function pauseState() {
      return (
        reduceQuery.matches ||
        hoverPaused ||
        keyboardFocus ||
        dragging ||
        externalPaused ||
        document.hidden
      );
    }

    /* Autoplay ticker — pauses for hover, keyboard focus, drag, lightbox. */
    window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1000, Math.max(0, now - lastTick));
      lastTick = now;
      if (pauseState()) return;
      autoElapsed += dt;
      if (autoElapsed >= AUTO_MS) {
        autoElapsed = 0;
        goTo(active + 1, { manual: false });
      }
    }, 180);

    /* Prev / next */
    if (prevBtn) prevBtn.addEventListener('click', () => goTo(active - 1, { manual: true, source: 'prev' }));
    if (nextBtn) nextBtn.addEventListener('click', () => goTo(active + 1, { manual: true, source: 'next' }));

    /* Card clicks: focus the active one; open the active one. */
    cards.forEach((card, i) => {
      card.addEventListener('click', e => {
        if (performance.now() < suppressClickUntil) {
          e.preventDefault();
          return;
        }
        if (i === active) {
          if (typeof options.onOpen === 'function') options.onOpen(i, card);
        } else {
          goTo(i, { manual: true, source: 'card' });
        }
      });
    });

    /* Pointer drag / swipe */
    let pointerId = null;
    let startX = 0, startY = 0, lastX = 0, lastTime = 0, velocity = 0;
    let lastDragDx = 0, movedEnough = false, dragIntent = null, cardWidth = 280;

    function onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (pointerId !== null) return;
      pointerId = e.pointerId;
      startX = lastX = e.clientX;
      startY = e.clientY;
      lastTime = performance.now();
      velocity = 0;
      lastDragDx = 0;
      movedEnough = false;
      dragIntent = null;
      dragging = false;
      const activeCard = cards[active];
      cardWidth = activeCard ? activeCard.getBoundingClientRect().width : 280;
      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerUp, { passive: true });
      window.addEventListener('pointercancel', onPointerUp, { passive: true });
    }

    function onPointerMove(e) {
      if (e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!dragging) {
        if (dragIntent === null) {
          if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
          dragIntent = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'horizontal' : 'vertical';
        }
        if (dragIntent !== 'horizontal') {
          // Vertical swipe: let the page scroll.
          return;
        }
        dragging = true;
        movedEnough = true;
        root.classList.add('is-dragging');
        if (typeof options.onDragStart === 'function') options.onDragStart();
      }
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      const dt = now - lastTime;
      if (dt > 0) {
        velocity = 0.7 * ((e.clientX - lastX) / dt) + 0.3 * velocity;
      }
      lastX = e.clientX;
      lastTime = now;
      lastDragDx = dx;
      const step = Math.max(80, cardWidth * 0.7);
      layout(active - dx / step);
    }

    function onPointerUp(e) {
      if (e.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      pointerId = null;

      if (!dragging) {
        dragging = false;
        root.classList.remove('is-dragging');
        return;
      }

      const dx = lastDragDx;
      const step = Math.max(80, cardWidth * 0.7);
      const isCancel = e.type === 'pointercancel';
      const fast = Math.abs(velocity) > 0.55;
      const far = Math.abs(dx) > step * 0.22;
      let target = active;

      if (!isCancel && (far || fast)) {
        if (Math.abs(dx) > step * 1.4) {
          target = mod(Math.round(active - dx / step), n);
        } else {
          const dir = Math.abs(velocity) > 0.55 && Math.abs(dx) < step * 0.35
            ? (velocity > 0 ? -1 : 1)
            : (dx > 0 ? -1 : 1);
          target = mod(active + dir, n);
        }
        suppressClickUntil = performance.now() + 160;
      } else if (far) {
        suppressClickUntil = performance.now() + 160;
      }

      dragging = false;
      root.classList.remove('is-dragging');
      // Snap with a smooth CSS transition from wherever the drag left the cards.
      goTo(target, { manual: target !== active, source: 'drag' });
    }

    stage.addEventListener('pointerdown', onPointerDown);

    /* Hover pauses autoplay (mouse / trackpad only) */
    root.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'touch') hoverPaused = true;
    });
    root.addEventListener('pointerleave', () => {
      hoverPaused = false;
    });

    /* Keyboard focus pauses autoplay, mouse focus doesn't. */
    root.addEventListener('focusin', e => {
      let visibleFocus = true;
      try {
        visibleFocus = e.target.matches(':focus-visible');
      } catch (err) {
        visibleFocus = false;
      }
      if (visibleFocus) keyboardFocus = true;
    });
    root.addEventListener('focusout', e => {
      if (!root.contains(e.relatedTarget)) keyboardFocus = false;
    });

    /* Keyboard arrows anywhere inside the carousel. */
    root.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target;
      if (!(t instanceof Element) || !root.contains(t)) return;
      const isCard = t.classList.contains('memory-card');
      const forwardKeys = ['ArrowRight', 'ArrowDown'];
      const backKeys = ['ArrowLeft', 'ArrowUp'];
      if (forwardKeys.includes(e.key) || backKeys.includes(e.key)) {
        // Let vertical arrows scroll when focus is not on a card.
        if (!isCard && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) return;
        e.preventDefault();
        const dir = forwardKeys.includes(e.key) ? 1 : -1;
        goTo(active + dir, { manual: true, source: 'keyboard' });
        if (isCard) focusActiveCard();
      } else if (isCard && e.key === 'Home') {
        e.preventDefault();
        goTo(0, { manual: true, source: 'keyboard' });
        focusActiveCard();
      } else if (isCard && e.key === 'End') {
        e.preventDefault();
        goTo(n - 1, { manual: true, source: 'keyboard' });
        focusActiveCard();
      }
    });

    function focusActiveCard() {
      const target = cards[active];
      if (target) {
        // Wait a frame so the card is no longer aria-hidden when it arrives.
        window.requestAnimationFrame(() => {
          target.focus({ preventScroll: true });
        });
      }
    }

    function updateAutoLabel() {
      if (!autoEl || !autoTextNode) return;
      autoTextNode.textContent = reduceQuery.matches ? ' yours to turn' : ' turning slowly';
    }
    updateAutoLabel();
    if (typeof reduceQuery.addEventListener === 'function') {
      reduceQuery.addEventListener('change', updateAutoLabel);
    } else if (typeof reduceQuery.addListener === 'function') {
      reduceQuery.addListener(updateAutoLabel);
    }

    // Initial paint.
    layout(active);
    updateUI({ manual: false });
    lastTick = performance.now();

    return {
      goTo: (i, opts) => goTo(i, opts),
      next: () => goTo(active + 1, { manual: true, source: 'api' }),
      prev: () => goTo(active - 1, { manual: true, source: 'api' }),
      getActive: () => active,
      getCount: () => n,
      setPaused: flag => {
        externalPaused = !!flag;
      }
    };
  };
})();

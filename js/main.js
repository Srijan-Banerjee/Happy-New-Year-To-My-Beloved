/* ═══════════════════════════════════════════════════════════════
   main.js — the heart of the experience.
   Intro, music dock, lightbox, scroll-aware UI, reveals and tilts.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const NY = (window.NYMonali = window.NYMonali || {});
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const pad2 = n => String(n).padStart(2, '0');
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduceMotion = () => reduceQuery.matches;
  const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

  const formatTime = sec => {
    const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
    return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
  };

  /* ───────────── The six frames (lightbox content) ───────────── */
  const MEMORIES = [
    {
      id: 'hand-hold',
      card: 'assets/images/hand-hold-card.jpg',
      full: 'assets/images/hand-hold-full.jpg',
      title: 'Your hand in mine',
      script: 'the safest place',
      text: 'In a room full of noise, my whole world still narrows down to your fingers laced through mine. With you, even the quietest moment feels like home.',
      alt: 'A black-and-white close-up of Srijan and Monali’s hands laced together over a café table.'
    },
    {
      id: 'head-kiss',
      card: 'assets/images/head-kiss-card.jpg',
      full: 'assets/images/head-kiss-full.jpg',
      title: 'Right where I belong',
      script: 'a little kiss, a lot of forever',
      text: 'A kiss on your head and a quiet promise to myself — in every version of this life, I’d find my way back to you.',
      alt: 'Srijan kissing the top of Monali’s head while she looks toward the camera in warm pink light.'
    },
    {
      id: 'hug',
      card: 'assets/images/hug-card.jpg',
      full: 'assets/images/hug-full.jpg',
      title: 'Home is you',
      script: 'tucked into you',
      text: 'Your head on my shoulder, my arms full of you. Of all the places I’ve ever been, this one feels the most like home.',
      alt: 'Monali tucked into Srijan’s arms, her face resting against his shoulder, his arm wrapped around her.'
    },
    {
      id: 'random-date',
      card: 'assets/images/random-date-card.jpg',
      full: 'assets/images/random-date-full.jpg',
      title: 'No occasion. Just us.',
      script: 'my favourite kind of day',
      text: 'No big plans, no reason to dress up — just you, me, and a camera we almost forgot to use. These are the days I’d live over and over.',
      alt: 'A warm, grainy selfie of Srijan and Monali in white outfits, smiling together.'
    },
    {
      id: 'rose',
      card: 'assets/images/rose-card.jpg',
      full: 'assets/images/rose-full.jpg',
      title: 'Softly, always',
      script: 'in every little thing',
      text: 'The way you tilt your head, the way my hand finds your hair without thinking. Tender was never something I understood until you.',
      alt: 'A black-and-white photograph of Srijan gently holding Monali’s hair as she adjusts her glasses.'
    },
    {
      id: 'sm',
      card: 'assets/images/sm-card.jpg',
      full: 'assets/images/sm-full.jpg',
      title: 'My partner in crime',
      script: 'us, against everything',
      text: 'Matching masks, hidden grins, and a promise we didn’t need to say out loud: whatever comes next, it’s you and me against everything.',
      alt: 'A black-and-white photo of Srijan and Monali wearing Spider-Man masks with little pink bows.'
    }
  ];

  const state = {
    entering: false,
    entered: false,
    lightboxOpen: false,
    lightboxClosing: false,
    lbIndex: 0,
    blocked: false,
    audioError: false,
    scrubbing: false
  };

  const root = document.documentElement;
  let carouselApi = null;
  let audio = null;
  let enterBtn = null;
  let intro = null;
  let page = null;
  let heroTitle = null;
  let musicDock = null;
  let musicToggle = null;
  let musicSub = null;
  let progressEl = null;
  let musicTime = null;
  let musicDur = null;

  let lightbox = null;
  let lbImg = null;
  let lbTitle = null;
  let lbText = null;
  let lbScript = null;
  let lbCount = null;
  let lbClose = null;
  let lbPrev = null;
  let lbNext = null;
  let lbTrigger = null;
  let lbCloseTimer = 0;
  let lbLoadToken = 0;
  let lbKeyHandler = null;
  let introKeyHandler = null;

  /* ═══════════════════════════════════════════════════════════════
     LIGHTBOX
     ═══════════════════════════════════════════════════════════════ */
  function fillLightbox(index) {
    const item = MEMORIES[index];
    if (!item) return;
    state.lbIndex = index;
    const token = ++lbLoadToken;

    lbImg.classList.add('is-loading');
    lbImg.onload = () => {
      if (token === lbLoadToken) lbImg.classList.remove('is-loading');
    };
    lbImg.onerror = () => {
      if (token === lbLoadToken) lbImg.classList.remove('is-loading');
    };
    lbImg.src = item.full;
    lbImg.alt = item.alt;
    if (lbImg.complete && lbImg.naturalWidth > 0) lbImg.classList.remove('is-loading');

    lbScript.textContent = item.script;
    lbTitle.textContent = item.title;
    lbText.textContent = item.text;
    lbCount.textContent = `${pad2(index + 1)} / ${pad2(MEMORIES.length)}`;

    // Quietly warm the neighbouring frames.
    const prev = (index - 1 + MEMORIES.length) % MEMORIES.length;
    const next = (index + 1) % MEMORIES.length;
    [prev, next].forEach(i => {
      const pre = new Image();
      pre.src = MEMORIES[i].full;
    });
  }

  function getLightboxFocusable() {
    return [lbClose, lbPrev, lbNext].filter(el => el && !el.hidden && el.offsetParent !== null);
  }

  function onLightboxKey(e) {
    if (!state.lightboxOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeLightbox();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      fillLightbox((state.lbIndex + 1) % MEMORIES.length);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      fillLightbox((state.lbIndex - 1 + MEMORIES.length) % MEMORIES.length);
    } else if (e.key === 'Tab') {
      const focusables = getLightboxFocusable();
      if (!focusables.length) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const inside = lightbox.contains(document.activeElement);
      if (e.shiftKey) {
        if (!inside || document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (!inside || document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function openLightbox(index, trigger) {
    if (state.lightboxOpen) {
      fillLightbox(index);
      return;
    }
    window.clearTimeout(lbCloseTimer);
    state.lightboxOpen = true;
    state.lightboxClosing = false;
    lbTrigger = trigger || document.activeElement;

    fillLightbox(index);
    lightbox.hidden = false;
    document.body.classList.add('is-viewing');
    if (page) page.inert = true;
    if (carouselApi) carouselApi.setPaused(true);

    // Next frame so the opening transition always runs.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => lightbox.classList.add('is-open'));
    });

    document.addEventListener('keydown', onLightboxKey);
    window.setTimeout(() => {
      if (lbClose) lbClose.focus({ preventScroll: true });
    }, 40);
  }

  function closeLightbox() {
    if (!state.lightboxOpen || state.lightboxClosing) return;
    state.lightboxOpen = false;
    state.lightboxClosing = true;
    lightbox.classList.remove('is-open');
    document.removeEventListener('keydown', onLightboxKey);

    window.clearTimeout(lbCloseTimer);
    lbCloseTimer = window.setTimeout(() => {
      lightbox.hidden = true;
      lightbox.classList.remove('is-open');
      state.lightboxClosing = false;
      document.body.classList.remove('is-viewing');
      if (page) page.inert = false;
      if (carouselApi) carouselApi.setPaused(false);

      // Return focus to the frame the carousel is showing.
      let target = null;
      if (carouselApi && $('#carouselStage')) {
        const activeIndex = carouselApi.getActive();
        target = $(`.memory-card[data-index="${activeIndex}"]`);
      }
      if (!target || target.offsetParent === null) target = lbTrigger;
      if (target && typeof target.focus === 'function' && document.contains(target)) {
        target.focus({ preventScroll: true });
      }
    }, 420);
  }

  function initLightbox() {
    lightbox = $('#lightbox');
    if (!lightbox) return;
    lbImg = $('#lbImg');
    lbTitle = $('#lbTitle');
    lbText = $('#lbText');
    lbScript = $('#lbScript');
    lbCount = $('#lbCount');
    lbClose = $('#lbClose');
    lbPrev = $('#lbPrev');
    lbNext = $('#lbNext');

    if (lbClose) lbClose.addEventListener('click', closeLightbox);
    const backdrop = $('[data-close]', lightbox);
    if (backdrop) backdrop.addEventListener('click', closeLightbox);
    if (lbPrev) lbPrev.addEventListener('click', () => fillLightbox((state.lbIndex - 1 + MEMORIES.length) % MEMORIES.length));
    if (lbNext) lbNext.addEventListener('click', () => fillLightbox((state.lbIndex + 1) % MEMORIES.length));

    // Touch / mouse swipe inside the lightbox.
    let sx = 0, sy = 0, tracking = false;
    const shell = $('.lightbox__shell', lightbox);
    if (shell) {
      shell.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        tracking = true;
        sx = e.clientX;
        sy = e.clientY;
      });
      shell.addEventListener('pointerup', e => {
        if (!tracking) return;
        tracking = false;
        const dx = e.clientX - sx;
        const dy = e.clientY - sy;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          fillLightbox((state.lbIndex + (dx < 0 ? 1 : -1) + MEMORIES.length) % MEMORIES.length);
        }
      });
      shell.addEventListener('pointercancel', () => { tracking = false; });
    }
  }

  /* ═══════════════════════════════════════════════════════════════
     MUSIC DOCK
     ═══════════════════════════════════════════════════════════════ */
  const TARGET_VOLUME = 0.55;
  let fadeRaf = 0;

  function getDuration() {
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) return audio.duration;
    return 323; // 5:23 — the known length of Tum Se Hi
  }

  function cancelFade() {
    if (fadeRaf) {
      window.cancelAnimationFrame(fadeRaf);
      fadeRaf = 0;
    }
  }

  function fadeVolumeTo(target, ms) {
    if (!audio) return;
    cancelFade();
    target = clamp(target, 0, 1);
    if (reduceMotion() || ms <= 0) {
      audio.volume = target;
      return;
    }
    const from = audio.volume;
    const t0 = performance.now();
    const ease = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
    const step = now => {
      fadeRaf = 0;
      const k = clamp((now - t0) / ms, 0, 1);
      if (audio.paused) {
        audio.volume = target;
        return;
      }
      audio.volume = clamp(from + (target - from) * ease(k), 0, 1);
      if (k < 1) fadeRaf = window.requestAnimationFrame(step);
    };
    fadeRaf = window.requestAnimationFrame(step);
  }

  function syncMusicUI() {
    if (!audio || !musicDock) return;
    const playing = !audio.paused && !audio.ended;
    musicDock.classList.toggle('is-playing', playing);
    if (musicToggle) {
      musicToggle.setAttribute('aria-label', playing ? 'Pause Tum Se Hi' : 'Play Tum Se Hi');
      musicToggle.setAttribute('aria-pressed', playing ? 'true' : 'false');
    }
    if (musicSub) {
      if (state.audioError) musicSub.textContent = 'Song unavailable — check the audio file';
      else if (state.blocked && !playing) musicSub.textContent = 'Tap play to start our song';
      else musicSub.textContent = 'Pritam · Mohit Chauhan';
    }
    root.dataset.song = state.audioError ? 'error' : playing ? 'playing' : state.blocked ? 'blocked' : 'paused';
  }

  function updateMusicProgress(forceTime) {
    if (!audio || !progressEl) return;
    const duration = getDuration();
    const current = forceTime != null ? forceTime : audio.currentTime || 0;
    const ratio = clamp(current / duration, 0, 1);
    progressEl.style.setProperty('--progress', (ratio * 100).toFixed(3) + '%');
    progressEl.setAttribute('aria-valuemax', String(Math.round(duration)));
    progressEl.setAttribute('aria-valuenow', String(Math.round(current)));
    progressEl.setAttribute('aria-valuetext', `${formatTime(current)} of ${formatTime(duration)}`);
    if (musicTime) musicTime.textContent = formatTime(current);
    if (musicDur) musicDur.textContent = formatTime(duration);
  }

  function markBlocked() {
    state.blocked = true;
    if (audio) audio.volume = TARGET_VOLUME;
    syncMusicUI();
  }

  function startInitialPlayback() {
    if (!audio) return;
    state.blocked = false;
    state.audioError = false;
    audio.volume = 0;
    cancelFade();
    let promise;
    try {
      // Called synchronously inside the click gesture — this is what lets the song start.
      promise = audio.play();
    } catch (err) {
      markBlocked();
      return;
    }
    if (promise && typeof promise.then === 'function') {
      promise
        .then(() => {
          state.blocked = false;
          if (!audio.paused) fadeVolumeTo(TARGET_VOLUME, 2200);
          else audio.volume = TARGET_VOLUME;
          syncMusicUI();
        })
        .catch(() => {
          markBlocked();
        });
    } else {
      fadeVolumeTo(TARGET_VOLUME, 2200);
      syncMusicUI();
    }
  }

  function toggleMusic() {
    if (!audio) return;
    if (audio.paused) {
      state.blocked = false;
      state.audioError = false;
      cancelFade();
      const from = audio.volume;
      let promise;
      try {
        promise = audio.play();
      } catch (err) {
        markBlocked();
        return;
      }
      if (promise && typeof promise.then === 'function') {
        promise
          .then(() => {
            state.blocked = false;
            fadeVolumeTo(TARGET_VOLUME, from < 0.05 ? 900 : 450);
            syncMusicUI();
          })
          .catch(() => {
            markBlocked();
          });
      } else {
        fadeVolumeTo(TARGET_VOLUME, 450);
        syncMusicUI();
      }
    } else {
      audio.pause();
    }
  }

  function initMusic() {
    audio = $('#song');
    if (!audio) return;
    musicDock = $('#musicDock');
    musicToggle = $('#musicToggle');
    musicSub = $('#musicSub');
    progressEl = $('#musicProgress');
    musicTime = $('#musicTime');
    musicDur = $('#musicDur');

    audio.volume = TARGET_VOLUME;
    audio.loop = true;

    if (musicToggle) musicToggle.addEventListener('click', toggleMusic);

    audio.addEventListener('play', () => {
      syncMusicUI();
    });
    audio.addEventListener('playing', () => {
      state.blocked = false;
      state.audioError = false;
      syncMusicUI();
    });
    audio.addEventListener('pause', () => {
      cancelFade();
      syncMusicUI();
    });
    audio.addEventListener('ended', () => syncMusicUI());
    audio.addEventListener('timeupdate', () => {
      if (!state.scrubbing) updateMusicProgress();
    });
    audio.addEventListener('loadedmetadata', () => updateMusicProgress());
    audio.addEventListener('durationchange', () => updateMusicProgress());
    audio.addEventListener('seeked', () => updateMusicProgress());
    audio.addEventListener('error', () => {
      state.audioError = true;
      syncMusicUI();
    });

    if (progressEl) {
      const seekToRatio = ratio => {
        if (!audio) return;
        const duration = getDuration();
        const target = clamp(ratio, 0, 1) * duration;
        try {
          audio.currentTime = target;
        } catch (err) {
          // Metadata may not be ready yet on very slow connections.
        }
        updateMusicProgress(target);
      };
      const ratioFromEvent = e => {
        const rect = progressEl.getBoundingClientRect();
        if (!rect.width) return 0;
        return clamp((e.clientX - rect.left) / rect.width, 0, 1);
      };
      const onScrubMove = e => {
        if (!state.scrubbing) return;
        seekToRatio(ratioFromEvent(e));
      };
      const onScrubEnd = () => {
        if (!state.scrubbing) return;
        state.scrubbing = false;
        progressEl.classList.remove('is-scrubbing');
        window.removeEventListener('pointermove', onScrubMove);
        window.removeEventListener('pointerup', onScrubEnd);
        window.removeEventListener('pointercancel', onScrubEnd);
        updateMusicProgress();
      };
      progressEl.addEventListener('pointerdown', e => {
        if (e.button !== undefined && e.button !== 0) return;
        state.scrubbing = true;
        progressEl.classList.add('is-scrubbing');
        seekToRatio(ratioFromEvent(e));
        window.addEventListener('pointermove', onScrubMove);
        window.addEventListener('pointerup', onScrubEnd);
        window.addEventListener('pointercancel', onScrubEnd);
        e.preventDefault();
      });
      progressEl.addEventListener('keydown', e => {
        const duration = getDuration();
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(duration, audio.currentTime + 5);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, audio.currentTime - 5);
        else if (e.key === 'PageUp') next = Math.min(duration, audio.currentTime + 15);
        else if (e.key === 'PageDown') next = Math.max(0, audio.currentTime - 15);
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = Math.max(0, duration - 1);
        if (next != null) {
          e.preventDefault();
          try {
            audio.currentTime = next;
          } catch (err) { /* ignore */ }
          updateMusicProgress(next);
        }
      });
    }

    updateMusicProgress(0);
    syncMusicUI();
  }

  /* ═══════════════════════════════════════════════════════════════
     INTRO — opening the sealed letter
     ═══════════════════════════════════════════════════════════════ */
  function onIntroKey(e) {
    if (state.entered) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (enterBtn) enterBtn.focus({ preventScroll: true });
    }
  }

  function revealSite() {
    state.entered = true;
    root.dataset.entered = 'true';
    if (intro) intro.inert = true;
    if (page) {
      page.inert = false;
      page.removeAttribute('inert');
    }
    document.body.classList.remove('is-locked');
    document.body.classList.add('is-entered');
    if (musicDock) musicDock.classList.add('is-visible');
    if (heroTitle) heroTitle.focus({ preventScroll: true });
  }

  function finishIntro() {
    if (intro) {
      intro.hidden = true;
      intro.classList.remove('is-opening');
      intro.removeAttribute('aria-busy');
    }
  }

  function enterSite() {
    if (state.entering || state.entered) return;
    state.entering = true;

    // 1. Start the song immediately, inside the user's gesture.
    startInitialPlayback();

    // 2. Animate the envelope open.
    const still = reduceMotion();
    if (intro) {
      intro.classList.add('is-opening');
      intro.setAttribute('aria-busy', 'true');
    }
    if (enterBtn) enterBtn.setAttribute('aria-disabled', 'true');

    // 3. Reveal the page as the overlay dissolves, then remove the overlay.
    window.setTimeout(revealSite, still ? 20 : 1480);
    window.setTimeout(finishIntro, still ? 90 : 1980);
  }

  function initIntro() {
    intro = $('#intro');
    enterBtn = $('#enterBtn');
    page = $('#page');
    heroTitle = $('#hero-title');

    if (enterBtn) enterBtn.addEventListener('click', enterSite);
    introKeyHandler = onIntroKey;
    document.addEventListener('keydown', introKeyHandler);

    // Focus starts on the single action of the intro dialog.
    window.setTimeout(() => {
      if (enterBtn && !state.entered) enterBtn.focus({ preventScroll: true });
    }, 60);
  }

  /* ═══════════════════════════════════════════════════════════════
     SCROLL UI — progress bar, topbar, scrollspy
     ═══════════════════════════════════════════════════════════════ */
  function initScrollUI() {
    const topbar = $('#topbar');
    const bar = $('#scrollProgress');
    const navLinks = $$('.nav a[data-nav]');
    const spySections = ['frames', 'letter', 'promises', 'wish']
      .map(id => document.getElementById(id))
      .filter(Boolean);
    let currentNav = '';
    let ticking = false;

    function update() {
      ticking = false;
      const y = window.scrollY || window.pageYOffset || 0;
      if (topbar) topbar.classList.toggle('is-scrolled', y > 24);
      if (bar) {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        bar.style.transform = `scaleX(${clamp(y / max, 0, 1).toFixed(4)})`;
      }

      // Which chapter crosses the middle of the viewport?
      const line = window.innerHeight * 0.48;
      let nextNav = '';
      for (const sec of spySections) {
        const r = sec.getBoundingClientRect();
        if (r.top <= line && r.bottom >= line) {
          nextNav = sec.id;
          break;
        }
      }
      if (nextNav !== currentNav) {
        currentNav = nextNav;
        navLinks.forEach(a => {
          const on = a.getAttribute('data-nav') === currentNav;
          a.classList.toggle('is-active', on);
          if (on) a.setAttribute('aria-current', 'location');
          else a.removeAttribute('aria-current');
        });
      }
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
  }

  /* ═══════════════════════════════════════════════════════════════
     REVEALS — gentle fade-ups as sections enter the viewport
     ═══════════════════════════════════════════════════════════════ */
  function initReveals() {
    const items = $$('[data-reveal]');
    if (!items.length) return;
    if (!('IntersectionObserver' in window)) {
      items.forEach(el => el.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -5% 0px' }
    );
    items.forEach(el => io.observe(el));
  }

  /* ═══════════════════════════════════════════════════════════════
     TILTS — promise cards follow the pointer; the letter breathes
     ═══════════════════════════════════════════════════════════════ */
  function initTilts() {
    if (!finePointerQuery.matches) return;

    $$('.promise-card[data-tilt]').forEach(card => {
      let raf = 0;
      let px = 0, py = 0;
      const apply = () => {
        raf = 0;
        if (reduceMotion()) return;
        card.style.setProperty('--rx', (-py * 7.5).toFixed(2) + 'deg');
        card.style.setProperty('--ry', (px * 9.5).toFixed(2) + 'deg');
        card.style.setProperty('--mx', ((px + 0.5) * 100).toFixed(1) + '%');
        card.style.setProperty('--my', ((py + 0.5) * 100).toFixed(1) + '%');
      };
      card.addEventListener('pointermove', e => {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (reduceMotion()) return;
        const r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        px = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5);
        py = clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5);
        card.classList.add('is-tilting');
        if (!raf) raf = window.requestAnimationFrame(apply);
      });
      card.addEventListener('pointerleave', () => {
        if (raf) {
          window.cancelAnimationFrame(raf);
          raf = 0;
        }
        card.classList.remove('is-tilting');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--mx', '50%');
        card.style.setProperty('--my', '0%');
      });
    });

    const scene = $('.letter__scene');
    const paper = $('#paper');
    if (scene && paper) {
      scene.addEventListener('pointermove', e => {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (reduceMotion()) return;
        const r = scene.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const nx = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5);
        const ny = clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5);
        paper.style.setProperty('--ry', (nx * 6.5).toFixed(2) + 'deg');
        paper.style.setProperty('--rx', (-ny * 4.6).toFixed(2) + 'deg');
      });
      scene.addEventListener('pointerleave', () => {
        paper.style.setProperty('--ry', '0deg');
        paper.style.setProperty('--rx', '0deg');
      });
    }
  }

  /* ═══════════════════════════════════════════════════════════════
     BOOT
     ═══════════════════════════════════════════════════════════════ */
  function init() {
    initLightbox();
    initMusic();
    initIntro();

    // Decorative layers and interactive set pieces.
    if (typeof NY.initHeart === 'function') NY.initHeart();
    if (typeof NY.initAmbient === 'function') NY.initAmbient();
    if (typeof NY.initFinale === 'function') NY.initFinale();
    if (typeof NY.initCarousel === 'function') {
      carouselApi = NY.initCarousel({
        onOpen: (index, trigger) => openLightbox(index, trigger)
      });
    }

    initScrollUI();
    initReveals();
    initTilts();

    // Thing to hold on to for debugging / QA in the console.
    NY.lightbox = { open: openLightbox, close: closeLightbox };
    NY.carousel = () => carouselApi;
    NY.state = () => ({
      entered: state.entered,
      lightboxOpen: state.lightboxOpen,
      blocked: state.blocked,
      audioError: state.audioError,
      activeFrame: carouselApi ? carouselApi.getActive() : 0,
      songTime: audio ? audio.currentTime : 0,
      songPaused: audio ? audio.paused : true,
      volume: audio ? audio.volume : 0
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

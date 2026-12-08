/**
 * Main interactions:
 * - Sticky nav scroll state & active section highlighting
 * - Mobile nav toggle
 * - Progressive disclosure for Case Studies
 * - Subtle scroll-reveal animations
 */

(function initMain() {
  const nav = document.querySelector('.site-nav');
  const navToggle = document.querySelector('.nav-toggle');
  const navLinks = document.querySelector('.nav-links');
  const navAnchors = document.querySelectorAll('.nav-links a[href^="#"]');

  // 1. Sticky nav appearance & clear active highlight near top
  function onScroll() {
    if (!nav) return;
    nav.classList.toggle('is-scrolled', window.scrollY > 24);
    if (window.scrollY < 180) {
      navAnchors.forEach((a) => a.classList.remove('is-active'));
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // 2. Mobile navigation menu
  if (navToggle && navLinks) {
    navToggle.addEventListener('click', () => {
      const expanded = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', String(!expanded));
      navLinks.classList.toggle('is-open', !expanded);
    });

    navAnchors.forEach((link) => {
      link.addEventListener('click', () => {
        navToggle.setAttribute('aria-expanded', 'false');
        navLinks.classList.remove('is-open');
      });
    });
  }

  // 3. Case Study 3-Tab Showcase Carousel + Progressive Disclosure
  const caseShowcase = document.querySelector('[data-case-showcase]');
  if (caseShowcase) {
    const tabs = Array.from(caseShowcase.querySelectorAll('.case-tab'));
    const slides = Array.from(caseShowcase.querySelectorAll('.case-slide'));
    const stageEl = caseShowcase.querySelector('[data-case-stage]');
    const accentBar = caseShowcase.querySelector('[data-case-accent]');
    const counterEl = caseShowcase.querySelector('.case-nav__counter');
    const prevBtn = caseShowcase.querySelector('[data-case-prev]');
    const nextBtn = caseShowcase.querySelector('[data-case-next]');
    let activeIdx = 0;

    const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let glowTargetX = 140;
    let glowTargetY = 0;
    let glowCurrentX = 140;
    let glowCurrentY = 0;
    let glowVelX = 0;
    let glowVelY = 0;
    let glowRaf = null;
    let hasPointerMoved = false;

    function applyGlow(x, y) {
      if (!stageEl) return;
      stageEl.style.setProperty('--glow-x', `${x.toFixed(1)}px`);
      stageEl.style.setProperty('--glow-y', `${y.toFixed(1)}px`);
    }

    function animateGlow() {
      const dx = glowTargetX - glowCurrentX;
      const dy = glowTargetY - glowCurrentY;

      // Overdamped spring (stiffness 0.008, damping ratio 1.2) for slow, lush ease-in and ease-out
      const stiffness = 0.006;
      const dampingRatio = 2;
      const damping = 2 * dampingRatio * Math.sqrt(stiffness);

      glowVelX += dx * stiffness - glowVelX * damping;
      glowVelY += dy * stiffness - glowVelY * damping;

      glowCurrentX += glowVelX;
      glowCurrentY += glowVelY;
      applyGlow(glowCurrentX, glowCurrentY);

      if (
        Math.abs(dx) < 0.35 &&
        Math.abs(dy) < 0.35 &&
        Math.abs(glowVelX) < 0.05 &&
        Math.abs(glowVelY) < 0.05
      ) {
        glowCurrentX = glowTargetX;
        glowCurrentY = glowTargetY;
        glowVelX = 0;
        glowVelY = 0;
        applyGlow(glowCurrentX, glowCurrentY);
        glowRaf = null;
        return;
      }

      glowRaf = requestAnimationFrame(animateGlow);
    }

    function setGlowTarget(x, y, immediate = false) {
      glowTargetX = x;
      glowTargetY = y;
      if (immediate || prefersReducedMotion) {
        glowCurrentX = x;
        glowCurrentY = y;
        applyGlow(x, y);
        return;
      }
      if (!glowRaf) {
        glowRaf = requestAnimationFrame(animateGlow);
      }
    }

    function syncGlowPosition(immediate = false) {
      if (!stageEl || !tabs[activeIdx]) return;
      if (!hasFinePointer || window.innerWidth <= 720) {
        stageEl.style.removeProperty('--glow-x');
        stageEl.style.removeProperty('--glow-y');
        return;
      }
      if (hasPointerMoved) return;
      const tabRect = tabs[activeIdx].getBoundingClientRect();
      const stageRect = stageEl.getBoundingClientRect();
      const restX = Math.round(tabRect.left + tabRect.width / 2 - stageRect.left);
      setGlowTarget(restX, 0, immediate);
    }

    if (stageEl && hasFinePointer) {
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || window.innerWidth <= 720) return;
        hasPointerMoved = true;
        const rect = stageEl.getBoundingClientRect();
        const pad = 40;
        const x = Math.min(rect.width + pad, Math.max(-pad, e.clientX - rect.left));
        const y = Math.min(rect.height + pad, Math.max(-pad, e.clientY - rect.top));
        setGlowTarget(x, y);
      }, { passive: true });
    }

    function showSlide(nextIdx) {
      const total = slides.length;
      activeIdx = ((nextIdx % total) + total) % total;

      tabs.forEach((tab, i) => {
        const active = i === activeIdx;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
      });

      slides.forEach((slide, i) => {
        const active = i === activeIdx;
        slide.classList.toggle('is-active', active);
        slide.hidden = !active;
      });

      const activeSlide = slides[activeIdx];
      if (stageEl && activeSlide) {
        const accent = activeSlide.dataset.accent || 'coral';
        stageEl.dataset.activeAccent = accent;
      }

      if (counterEl) {
        counterEl.textContent = `${activeIdx + 1} / ${total}`;
      }

      syncGlowPosition(false);
    }

    window.addEventListener('resize', () => syncGlowPosition(true));
    syncGlowPosition(true);

    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => showSlide(idx));
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          const next = (idx + 1) % tabs.length;
          showSlide(next);
          tabs[next].focus();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const prev = (idx - 1 + tabs.length) % tabs.length;
          showSlide(prev);
          tabs[prev].focus();
        }
      });
    });

    if (prevBtn) prevBtn.addEventListener('click', () => showSlide(activeIdx - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => showSlide(activeIdx + 1));

    // Touch swipe on mobile
    if (stageEl) {
      let touchStartX = 0;
      let touchStartY = 0;
      stageEl.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });

      stageEl.addEventListener('touchend', (e) => {
        if (e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          showSlide(dx < 0 ? activeIdx + 1 : activeIdx - 1);
        }
      }, { passive: true });
    }

    // Cross-fading & panning image reel inside each Case Study media panel
    const reelButtons = Array.from(caseShowcase.querySelectorAll('[data-case-reel]'));

    function syncReelSpeed(slide) {
      if (!slide) return;
      const rate = slide.classList.contains('is-open') ? 0.25 : 1;
      slide.querySelectorAll('.case-photo').forEach((img) => {
        if (typeof img.getAnimations === 'function') {
          img.getAnimations().forEach((anim) => {
            anim.playbackRate = rate;
          });
        }
      });
    }

    reelButtons.forEach((btn) => {
      const photos = Array.from(btn.querySelectorAll('.case-photo'));
      const dotsWrap = btn.querySelector('.case-media-dots');
      if (photos.length <= 1) {
        if (dotsWrap) dotsWrap.hidden = true;
        return;
      }

      let photoIdx = 0;
      let elapsedMs = 0;

      // Build tiny indicator dots
      const dots = photos.map((_, i) => {
        const dot = document.createElement('span');
        dot.className = i === 0 ? 'case-media-dot is-current' : 'case-media-dot';
        if (dotsWrap) dotsWrap.appendChild(dot);
        return dot;
      });

      function setReelFrame(nextPhotoIdx) {
        const prevIdx = photoIdx;
        photoIdx = nextPhotoIdx % photos.length;
        const outgoing = photos[prevIdx];
        const incoming = photos[photoIdx];

        if (outgoing && outgoing !== incoming) {
          outgoing.classList.remove('is-current');
          outgoing.classList.add('is-exiting');
          window.setTimeout(() => {
            outgoing.classList.remove('is-exiting');
          }, 1250);
        }

        if (incoming) {
          incoming.classList.remove('is-exiting', 'is-current');
          void incoming.offsetWidth;
          incoming.classList.add('is-current');
          syncReelSpeed(btn.closest('.case-slide'));
        }

        dots.forEach((d, i) => d.classList.toggle('is-current', i === photoIdx));

        if (incoming) {
          btn.setAttribute('data-lightbox-src', incoming.getAttribute('src') || '');
          btn.setAttribute('data-lightbox-caption', incoming.dataset.caption || '');
        }
      }

      if (!prefersReducedMotion) {
        window.setInterval(() => {
          const parentSlide = btn.closest('.case-slide');
          if (!parentSlide || parentSlide.hidden) return;
          const speed = parentSlide.classList.contains('is-open') ? 0.25 : 1;
          elapsedMs += 200 * speed;
          if (elapsedMs >= 6200) {
            elapsedMs = 0;
            setReelFrame(photoIdx + 1);
          }
        }, 200);
      }
    });

    // Progressive disclosure drawer inside each slide
    slides.forEach((slide) => {
      const toggleBtn = slide.querySelector('.case-toggle');
      const details = slide.querySelector('.case-card__details');
      const labelEl = toggleBtn ? toggleBtn.querySelector('.case-toggle__label') : null;
      if (!toggleBtn || !details) return;

      toggleBtn.addEventListener('click', () => {
        const isOpen = slide.classList.toggle('is-open');
        toggleBtn.setAttribute('aria-expanded', String(isOpen));
        details.setAttribute('aria-hidden', String(!isOpen));
        if (labelEl) {
          labelEl.textContent = isOpen ? 'Show less' : 'Show more';
        }
        syncReelSpeed(slide);
      });
    });
  }

  // 3b. Mobile scroll-focus colour bleed for Approach pillar cards (touch / no-hover devices)
  const pillarCards = document.querySelectorAll('.pillar-card');
  const isTouchDevice = window.matchMedia('(hover: none)').matches;
  if (isTouchDevice && 'IntersectionObserver' in window && pillarCards.length) {
    const pillarObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle('is-active', entry.isIntersecting);
        });
      },
      { rootMargin: '-22% 0px -28% 0px', threshold: 0.2 }
    );

    pillarCards.forEach((card) => pillarObserver.observe(card));
  }

  // 3c. Journey cards: 3D pointer tilt on desktop, scroll-focus tilt + colour wash on mobile
  const journeySteps = document.querySelectorAll('.journey-step');
  const hasDesktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (journeySteps.length && !reducedMotion) {
    if (hasDesktopPointer) {
      journeySteps.forEach((step) => {
        const card = step.querySelector('.journey-step__card');
        if (!card) return;

        step.addEventListener('pointermove', (e) => {
          if (e.pointerType !== 'mouse') return;
          const rect = card.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;  // -1..1
          const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1; // -1..1
          const tiltY = (nx * 5).toFixed(2);
          const tiltX = (-ny * 3.5).toFixed(2);
          card.style.setProperty('--tilt-x', `${tiltX}deg`);
          card.style.setProperty('--tilt-y', `${tiltY}deg`);
        });

        step.addEventListener('pointerleave', () => {
          card.style.removeProperty('--tilt-x');
          card.style.removeProperty('--tilt-y');
        });
      });
    } else {
      let journeyScrollRaf = null;
      const updateActiveJourneyCard = () => {
        journeyScrollRaf = null;
        const focusY = window.innerHeight * 0.48;
        const maxDist = window.innerHeight * 0.32;
        let closestStep = null;
        let closestDist = Infinity;

        journeySteps.forEach((step) => {
          const rect = step.getBoundingClientRect();
          const midY = rect.top + rect.height / 2;
          const dist = Math.abs(midY - focusY);
          if (dist < maxDist && dist < closestDist) {
            closestDist = dist;
            closestStep = step;
          }
        });

        journeySteps.forEach((step) => {
          step.classList.toggle('is-active', step === closestStep);
        });
      };

      const onJourneyScroll = () => {
        if (!journeyScrollRaf) {
          journeyScrollRaf = requestAnimationFrame(updateActiveJourneyCard);
        }
      };

      window.addEventListener('scroll', onJourneyScroll, { passive: true });
      window.addEventListener('resize', onJourneyScroll, { passive: true });
      updateActiveJourneyCard();
    }
  }

  // 4. Active nav link tracking on scroll
  const sections = document.querySelectorAll('main section[id]');
  if ('IntersectionObserver' in window && sections.length && navAnchors.length) {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            navAnchors.forEach((a) => {
              a.classList.toggle('is-active', a.getAttribute('href') === `#${id}`);
            });
          }
        });
      },
      { rootMargin: '-35% 0px -55% 0px' }
    );

    sections.forEach((sec) => sectionObserver.observe(sec));
  }

  // 5. Subtle scroll-reveal for cards/steps
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && revealEls.length) {
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    revealEls.forEach((el) => revealObserver.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  // 6. Native image lightbox for Case Studies & Journey thumbnails
  const lightbox = document.getElementById('image-lightbox');
  if (lightbox && typeof lightbox.showModal === 'function') {
    const lbImg = lightbox.querySelector('.lightbox__img');
    const lbCaption = lightbox.querySelector('.lightbox__caption');
    const lbClose = lightbox.querySelector('.lightbox__close');
    const triggers = document.querySelectorAll('[data-lightbox-src]');

    triggers.forEach((btn) => {
      btn.addEventListener('click', () => {
        const src = btn.getAttribute('data-lightbox-src');
        const caption = btn.getAttribute('data-lightbox-caption') || '';
        const imgEl = btn.querySelector('img');
        if (lbImg) {
          lbImg.src = src;
          lbImg.alt = imgEl ? imgEl.alt : caption;
        }
        if (lbCaption) {
          lbCaption.textContent = caption;
          lbCaption.hidden = !caption;
        }
        lightbox.showModal();
      });
    });

    if (lbClose) {
      lbClose.addEventListener('click', () => lightbox.close());
    }

    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) lightbox.close();
    });
  }

  // 7. Dynamic footer year
  const yearEl = document.getElementById('footer-year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();

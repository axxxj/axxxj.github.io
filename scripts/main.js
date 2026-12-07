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

  // 3. Progressive disclosure for Case Study cards
  const caseCards = document.querySelectorAll('.case-card');
  caseCards.forEach((card) => {
    const toggleBtn = card.querySelector('.case-toggle');
    const details = card.querySelector('.case-card__details');
    const labelEl = toggleBtn ? toggleBtn.querySelector('.case-toggle__label') : null;

    if (!toggleBtn || !details) return;

    toggleBtn.addEventListener('click', () => {
      const isOpen = card.classList.toggle('is-open');
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
      details.setAttribute('aria-hidden', String(!isOpen));
      if (labelEl) {
        labelEl.textContent = isOpen ? 'Show less' : 'Explore case study';
      }
    });
  });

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

  // 6. Temporary debug toggle to compare Open (box-free), Light card, and Dark card
  const debugCardToggle = document.getElementById('debug-card-theme');
  const heroSection = document.getElementById('top');
  const heroCard = document.querySelector('.hero__card');
  if (debugCardToggle && heroSection && heroCard) {
    const modes = ['open', 'light', 'dark'];
    const labels = { open: 'Hero: Open', light: 'Hero: Light', dark: 'Hero: Dark' };
    let modeIdx = 0;

    debugCardToggle.addEventListener('click', () => {
      modeIdx = (modeIdx + 1) % modes.length;
      const mode = modes[modeIdx];

      heroSection.classList.toggle('is-open-layout', mode === 'open');
      heroCard.classList.toggle('is-open', mode === 'open');
      heroCard.classList.toggle('is-dark', mode === 'dark');
      debugCardToggle.textContent = labels[mode];
      window.dispatchEvent(new Event('resize'));
    });
  }

  // 7. Dynamic footer year
  const yearEl = document.getElementById('footer-year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

let initialized = false;
let lenis: Lenis | null = null;
let gateOpened = false;
let prefersReducedMotion = false;
const ambientAnimations: gsap.core.Animation[] = [];

function announceOpened(): void {
  document.documentElement.classList.remove('invitation-locked');
  document.documentElement.classList.remove('invitation-gate-open');
  lenis?.start();
  ScrollTrigger.refresh();
  window.dispatchEvent(new CustomEvent('wedding:opened'));

  const heroTitle = document.getElementById('hero-title');
  if (heroTitle) {
    heroTitle.setAttribute('tabindex', '-1');
    heroTitle.focus({ preventScroll: true });
  }
}

function finishGate(gate: HTMLElement): void {
  gate.setAttribute('aria-hidden', 'true');
  gate.style.display = 'none';
  announceOpened();
}

function bindGate(gate: HTMLElement): void {
  const openButton = document.getElementById('open-invitation');
  if (!openButton) return;

  const open = () => {
    if (gateOpened) return;
    gateOpened = true;
    openButton.setAttribute('aria-expanded', 'true');

    // Dispatch synchronously inside the user gesture so browser autoplay allows audio.
    window.dispatchEvent(new CustomEvent('wedding:open-request'));

    if (prefersReducedMotion) {
      finishGate(gate);
      return;
    }

    const panelLeft = gate.querySelector<HTMLElement>('.gate-panel--left');
    const panelRight = gate.querySelector<HTMLElement>('.gate-panel--right');
    const frame = gate.querySelector<HTMLElement>('.gate-frame');
    const florals = gate.querySelectorAll<HTMLElement>('.gate-floral');
    const gunungan = gate.querySelector<HTMLElement>('#gate-gunungan');
    const content = gate.querySelector<HTMLElement>('.gate-cover__content');
    const cta = gate.querySelector<HTMLElement>('.gate-cta');
    const seam = gate.querySelector<HTMLElement>('[data-gate-seam]');
    const sheen = gate.querySelector<HTMLElement>('.gate-sheen');
    const heroPhoto = document.getElementById('hero-photo');
    const heroInner = document.querySelector<HTMLElement>('.hero-inner');

    // The one-time entrance sheen must yield to the opening choreography.
    sheen?.remove();

    lenis?.stop();
    const timeline = gsap.timeline({
      defaults: { ease: 'power3.inOut' },
      onComplete: () => finishGate(gate),
    });

    // 1. The wax seal gives way.
    if (cta) {
      timeline.to(cta, { scale: 0.9, opacity: 0, duration: 0.42, ease: 'power2.in' }, 0);
    }

    // 2. The cover sheet lifts and drifts away.
    if (content) {
      timeline.to(
        content,
        {
          y: -30,
          scale: 1.025,
          opacity: 0,
          duration: 0.78,
          ease: 'power2.in',
        },
        0.04,
      );
    }

    if (gunungan) {
      timeline.to(gunungan, { scale: 1.18, opacity: 0, duration: 0.55, ease: 'power2.in' }, 0.18);
    }

    if (florals.length > 0) {
      timeline.to(florals, { opacity: 0, scale: 0.96, duration: 0.5, ease: 'power2.out' }, 0.2);
    }

    if (frame) {
      timeline.to(frame, { opacity: 0, duration: 0.45, ease: 'power2.out' }, 0.28);
    }

    // 3. Gold light spills through the parting seam.
    if (seam) {
      timeline.fromTo(
        seam,
        { opacity: 0, scaleX: 0.7 },
        { opacity: 0.45, scaleX: 1.15, duration: 0.4, ease: 'power2.out' },
        0.5,
      );
      timeline.to(seam, { opacity: 0, scaleX: 3.2, duration: 0.55, ease: 'power2.out' }, 0.92);
    }

    // 4. The royal doors swing open on a soft perspective.
    if (panelLeft) {
      timeline.to(panelLeft, { xPercent: -106, rotateY: -12, duration: 1.2, ease: 'expo.inOut' }, 0.36);
    }
    if (panelRight) {
      timeline.to(panelRight, { xPercent: 106, rotateY: 12, duration: 1.2, ease: 'expo.inOut' }, 0.36);
    }

    // 5. The page beneath settles into view while the doors clear.
    timeline.to(gate, { opacity: 0, duration: 0.5, ease: 'power2.out' }, 1.32);

    if (heroPhoto) {
      timeline.fromTo(
        heroPhoto,
        { scale: 1.06, opacity: 0.85 },
        { scale: 1, opacity: 1, duration: 1.5, ease: 'power2.out' },
        0.55,
      );
    }

    if (heroInner) {
      timeline.fromTo(
        heroInner,
        { y: 26, opacity: 0 },
        { y: 0, opacity: 1, duration: 1.05, ease: 'power2.out' },
        0.62,
      );
    }
  };

  openButton.addEventListener('click', open);
}

function setupAmbientMotion(): void {
  const floaters = gsap.utils.toArray<HTMLElement>('[data-ambient-float]');
  floaters.forEach((element, index) => {
    const distance = 6 + (index % 2) * 3;
    const tween = gsap.to(element, {
      y: index % 2 === 0 ? -distance : distance,
      x: index % 2 === 0 ? 4 : -4,
      rotation: index % 2 === 0 ? 2.5 : -2.5,
      duration: 4.8 + index * 0.7,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
      delay: index * 0.3,
    });
    ambientAnimations.push(tween);
  });

  const swayers = gsap.utils.toArray<HTMLElement>('[data-ambient-sway]');
  swayers.forEach((element, index) => {
    const tween = gsap.fromTo(
      element,
      { rotation: -3 },
      {
        rotation: 3,
        transformOrigin: 'bottom center',
        duration: 4.4 + index * 0.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      },
    );
    ambientAnimations.push(tween);
  });

  // Looping fade-in, gentle drift, and fade-out for decorative hydrangea petals.
  const petals = gsap.utils.toArray<HTMLElement>('[data-ambient-petal]');
  petals.forEach((petal, index) => {
    const driftX = index % 2 === 0 ? 18 : -18;
    const driftY = 46 + index * 10;
    const tl = gsap.timeline({ repeat: -1, delay: index * 2.1 });
    tl.fromTo(
      petal,
      { opacity: 0, x: 0, y: -12, rotation: -10, scale: 0.88 },
      {
        opacity: 0.75,
        x: driftX * 0.45,
        y: driftY * 0.4,
        rotation: 6,
        scale: 1,
        duration: 2.6,
        ease: 'sine.out',
      },
    ).to(petal, {
      opacity: 0,
      x: driftX,
      y: driftY,
      rotation: 20,
      scale: 0.92,
      duration: 3.4,
      ease: 'sine.in',
    });
    ambientAnimations.push(tl);
  });

  const candelabras = gsap.utils.toArray<HTMLElement>('[data-candelabra]');
  candelabras.forEach((element, index) => {
    const tween = gsap.fromTo(
      element,
      { opacity: 0.16, y: 0 },
      {
        opacity: 0.28,
        y: index % 2 === 0 ? -6 : 6,
        duration: 4.5 + index * 0.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      },
    );
    ambientAnimations.push(tween);
  });
}

function setupScrollMotion(): void {
  const hero = document.getElementById('hero');
  const heroPhoto = document.getElementById('hero-photo');

  // Generic parallax. Each layer drifts against its own section so decorative
  // florals, parasols, and backdrops all share the same deliberate depth.
  gsap.utils.toArray<HTMLElement>('[data-parallax]').forEach((layer) => {
    const speed = Number.parseFloat(layer.dataset.parallax ?? '0.3') || 0.3;
    const scope = layer.closest<HTMLElement>('section') ?? layer.parentElement ?? layer;

    gsap.fromTo(
      layer,
      { yPercent: speed * 6 },
      {
        yPercent: -speed * 6,
        ease: 'none',
        scrollTrigger: {
          trigger: scope,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.7,
        },
      },
    );
  });

  if (hero && heroPhoto) {
    gsap.to(heroPhoto, {
      scale: 1.05,
      ease: 'none',
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: 'bottom top',
        scrub: true,
      },
    });
  }

  // Skip React islands here: GSAP writes inline styles that would race hydration.
  // Islands that need a reveal get a plain Astro wrapper instead.
  const outsideIslands = (element: HTMLElement) => !element.closest('astro-island');

  // Smooth fade-in on enter and fade-out on leave across sections.
  gsap.utils
    .toArray<HTMLElement>('[data-reveal]')
    .filter(outsideIslands)
    .forEach((element) => {
      const masked = element.dataset.reveal === 'mask';

      gsap.fromTo(
        element,
        masked
          ? { y: 26, opacity: 0, clipPath: 'inset(0 0 100% 0)' }
          : { y: 26, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          ...(masked ? { clipPath: 'inset(0 0 0% 0)' } : {}),
          duration: masked ? 1.05 : 0.82,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: element,
            start: 'top 92%',
            end: 'bottom 8%',
            toggleActions: 'play reverse play reverse',
          },
        },
      );
    });

  // Mempelai portraits enter as stacked plates, then settle with a slow zoom.
  gsap.utils.toArray<HTMLElement>('[data-person-card]').forEach((card) => {
    gsap.fromTo(
      card,
      { y: 48, opacity: 0, scale: 0.962 },
      {
        y: 0,
        opacity: 1,
        scale: 1,
        duration: 0.98,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: card,
          start: 'top 90%',
          end: 'bottom 12%',
          toggleActions: 'play reverse play reverse',
        },
      },
    );

    const portrait = card.querySelector<HTMLElement>('[data-portrait-drift]');
    if (portrait) {
      gsap.fromTo(
        portrait,
        { scale: 1.14 },
        {
          scale: 1,
          duration: 1.7,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: card,
            start: 'top 88%',
            end: 'bottom 12%',
            toggleActions: 'play reverse play reverse',
          },
        },
      );

      gsap.fromTo(
        portrait,
        { yPercent: -3.5 },
        {
          yPercent: 3.5,
          ease: 'none',
          scrollTrigger: {
            trigger: card,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.8,
          },
        },
      );
    }
  });

  // Rangkaian Acara: the navy countdown lifts in, then each tile settles in sequence.
  const countdownCard = document.querySelector<HTMLElement>('[data-countdown-card]');
  if (countdownCard) {
    gsap.fromTo(
      countdownCard,
      { y: 42, opacity: 0, scale: 0.972 },
      {
        y: 0,
        opacity: 1,
        scale: 1,
        duration: 1,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: countdownCard,
          start: 'top 88%',
          end: 'bottom 12%',
          toggleActions: 'play reverse play reverse',
        },
      },
    );

    gsap.fromTo(
      countdownCard.querySelectorAll<HTMLElement>('[data-countdown-tile]'),
      { y: 18, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.62,
        stagger: 0.09,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: countdownCard,
          start: 'top 84%',
          end: 'bottom 12%',
          toggleActions: 'play reverse play reverse',
        },
      },
    );
  }

  gsap.utils.toArray<HTMLElement>('[data-event-card]').forEach((card) => {
    gsap.fromTo(
      card,
      { y: 42, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.9,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: card,
          start: 'top 91%',
          end: 'bottom 10%',
          toggleActions: 'play reverse play reverse',
        },
      },
    );
  });

  gsap.utils
    .toArray<HTMLElement>('[data-divider-reveal]')
    .filter(outsideIslands)
    .forEach((element) => {
      gsap.fromTo(
        element,
        { scaleX: 0, opacity: 0 },
        {
          scaleX: 1,
          opacity: 1,
          transformOrigin: 'center center',
          duration: 0.9,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: element,
            start: 'top 92%',
            end: 'bottom 8%',
            toggleActions: 'play reverse play reverse',
          },
        },
      );
    });

  const timelineTrack = document.querySelector<HTMLElement>('#love-story-line');
  if (timelineTrack) {
    gsap.fromTo(
      timelineTrack,
      { scaleY: 0 },
      {
        scaleY: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: '#love-story',
          start: 'top 65%',
          end: 'bottom 82%',
          scrub: 0.5,
        },
      },
    );
  }

  gsap.utils.toArray<HTMLElement>('[data-story-card]').forEach((card) => {
    const fromX = card.dataset.side === 'right' ? 24 : -24;
    gsap.fromTo(
      card,
      { x: fromX, opacity: 0 },
      {
        x: 0,
        opacity: 1,
        duration: 0.75,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: card,
          start: 'top 90%',
          end: 'bottom 10%',
          toggleActions: 'play reverse play reverse',
        },
      },
    );
  });

  gsap.utils.toArray<HTMLElement>('[data-story-photo]').forEach((photo) => {
    gsap.fromTo(
      photo,
      { yPercent: -5 },
      {
        yPercent: 5,
        ease: 'none',
        scrollTrigger: {
          trigger: photo,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
        },
      },
    );
  });

  gsap.utils.toArray<HTMLElement>('[data-gallery-item]').forEach((item, index) => {
    gsap.fromTo(
      item,
      { y: 18, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.65,
        delay: (index % 2) * 0.08,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: item,
          start: 'top 92%',
          end: 'bottom 8%',
          toggleActions: 'play reverse play reverse',
        },
      },
    );
  });
}

function setupLenis(): void {
  lenis = new Lenis({
    duration: 1.05,
    smoothWheel: true,
    wheelMultiplier: 0.9,
    touchMultiplier: 1.1,
  });

  lenis.stop();
  lenis.on('scroll', ScrollTrigger.update);

  gsap.ticker.add((time) => {
    lenis?.raf(time * 1000);
  });
  gsap.ticker.lagSmoothing(0);
}

function bindMotionToggle(): void {
  window.addEventListener('wedding:motion', (event) => {
    const paused = Boolean((event as CustomEvent<{ paused?: boolean }>).detail?.paused);
    document.documentElement.classList.toggle('motion-paused', paused);
    ambientAnimations.forEach((animation) => {
      if (paused) {
        animation.pause();
      } else {
        animation.resume();
      }
    });
  });

  window.addEventListener('wedding:refresh-scroll', () => {
    ScrollTrigger.refresh();
  });
}

export function initInvitationMotion(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  gsap.registerPlugin(ScrollTrigger);

  bindMotionToggle();

  const gate = document.getElementById('gate-cover');
  if (gate && !gateOpened) {
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.setProperty(
      '--gate-scrollbar',
      `${Math.max(0, Math.round(scrollbarWidth))}px`,
    );
    document.documentElement.classList.add('invitation-locked');
    document.documentElement.classList.add('invitation-gate-open');
    bindGate(gate);
  }

  if (prefersReducedMotion) {
    if (!gate) announceOpened();
    return;
  }

  setupLenis();
  setupAmbientMotion();
  setupScrollMotion();

  if (!gate) {
    announceOpened();
  }

  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });

  if (document.fonts && typeof document.fonts.ready?.then === 'function') {
    document.fonts.ready.then(() => ScrollTrigger.refresh()).catch(() => undefined);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const btnNavidad = document.getElementById('btnNavidad');

  // contenedor
  function getOrCreateOverlay(id, className) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = className;
      document.body.appendChild(el);
    }
    return el;
  }

  const snowOverlay = getOrCreateOverlay('snowOverlay', 'snow-overlay');
  const festiveOverlay = getOrCreateOverlay('festiveOverlay', 'festive-overlay');
  const clickOverlay = getOrCreateOverlay('clickOverlay', 'click-effects-overlay');
  const santaOverlay = getOrCreateOverlay('santaOverlay', 'santa-overlay');

  let snowInterval = null;
  let iconInterval = null;
  let santaInterval = null;

  const maxSnowflakes = 35;
  const festiveEmojis = ['🎅', '🎄', '🎁', '🦌', '⛄', '🔔', '🧦', '🍬', '⭐','👍'];

  const clickEmojis = ['⭐', '🫧', '❄️', '🌟', '🎄', '🎁'];

  // Crear copo blanco con borde negro
  function createSnowflake() {
    if (snowOverlay.childElementCount < maxSnowflakes) {
      const flake = document.createElement('div');
      flake.classList.add('snowflake');
      flake.innerHTML = '❄';

      const size = Math.random() * 12 + 16; // De 16px a 28px
      const startX = Math.random() * window.innerWidth;
      const duration = Math.random() * 5 + 4;
      const opacity = Math.random() * 0.4 + 0.6;

      flake.style.left = `${startX}px`;
      flake.style.fontSize = `${size}px`;
      flake.style.animationDuration = `${duration}s`;
      flake.style.opacity = opacity;

      snowOverlay.appendChild(flake);

      setTimeout(() => {
        flake.remove();
      }, duration * 1000);
    }
  }

  // Generar iconos flotantes desde abajo
  function createFestiveIcon() {
    const iconEl = document.createElement('div');
    iconEl.classList.add('floating-festive-icon');
    
    const randomEmoji = festiveEmojis[Math.floor(Math.random() * festiveEmojis.length)];
    iconEl.innerHTML = randomEmoji;

    const startX = Math.random() * (window.innerWidth - 60);
    const startY = window.innerHeight - 50 - (Math.random() * 150);
    const fontSize = Math.random() * 18 + 24;
    const duration = Math.random() * 2 + 2.5;

    iconEl.style.left = `${startX}px`;
    iconEl.style.top = `${startY}px`;
    iconEl.style.fontSize = `${fontSize}px`;
    iconEl.style.animationDuration = `${duration}s`;

    festiveOverlay.appendChild(iconEl);

    setTimeout(() => {
      iconEl.remove();
    }, duration * 1000);
  }

  // llevvar regalo
  function launchSantaFlight() {
    const santaEl = document.createElement('div');
    santaEl.classList.add('santa-flight');
    santaEl.innerHTML = '🦌🦌🛷🎅🎁🎁';

    santaOverlay.appendChild(santaEl);

    setTimeout(() => {
      santaEl.remove();
    }, 7000);
  }

  // Explosin al hacer clic
  function triggerClickBurst(e) {
    if (!document.body.classList.contains('christmas-mode')) return;

    for (let i = 0; i < 8; i++) {
      const particle = document.createElement('span');
      particle.classList.add('burst-particle');
      particle.innerHTML = clickEmojis[Math.floor(Math.random() * clickEmojis.length)];

      const size = Math.random() * 10 + 16;
      particle.style.fontSize = `${size}px`;
      particle.style.left = `${e.clientX}px`;
      particle.style.top = `${e.clientY}px`;

      const angle = Math.random() * Math.PI * 2;
      const distance = Math.random() * 70 + 30;
      const tx = Math.cos(angle) * distance;
      const ty = Math.sin(angle) * distance;

      particle.style.setProperty('--tx', `${tx}px`);
      particle.style.setProperty('--ty', `${ty}px`);

      clickOverlay.appendChild(particle);

      setTimeout(() => {
        particle.remove();
      }, 800);
    }
  }

  function startNavidad() {
    document.body.classList.add('christmas-mode');
    btnNavidad.classList.add('active');

    if (!snowInterval) snowInterval = setInterval(createSnowflake, 220);
    if (!iconInterval) iconInterval = setInterval(createFestiveIcon, 700);

    // Lanzar papa
    launchSantaFlight();
    if (!santaInterval) {
      santaInterval = setInterval(launchSantaFlight, 10000);
    }

    window.addEventListener('click', triggerClickBurst);
    localStorage.setItem('navidadTheme', 'enabled');
  }

  function stopNavidad() {
    document.body.classList.remove('christmas-mode');
    btnNavidad.classList.remove('active');

    if (snowInterval) { clearInterval(snowInterval); snowInterval = null; }
    if (iconInterval) { clearInterval(iconInterval); iconInterval = null; }
    if (santaInterval) { clearInterval(santaInterval); santaInterval = null; }

    window.removeEventListener('click', triggerClickBurst);

    if (snowOverlay) snowOverlay.innerHTML = '';
    if (festiveOverlay) festiveOverlay.innerHTML = '';
    if (clickOverlay) clickOverlay.innerHTML = '';
    if (santaOverlay) santaOverlay.innerHTML = '';

    localStorage.setItem('navidadTheme', 'disabled');
  }

  btnNavidad.addEventListener('click', () => {
    if (document.body.classList.contains('christmas-mode')) {
      stopNavidad();
    } else {
      startNavidad();
    }
  });

  if (localStorage.getItem('navidadTheme') === 'enabled') {
    startNavidad();
  }
});
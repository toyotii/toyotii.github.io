(() => {
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');

  // Orchestrated hero entrance (with immediate fallback for reduced-motion)
  if (quiet.matches) {
    document.body.classList.add('is-entered');
  } else {
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-entered')));
    setTimeout(() => document.body.classList.add('is-entered'), 350);
  }

  async function copyText(text) {
    if (!text) return false;
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const tmp = document.createElement('textarea');
      tmp.value = text;
      tmp.setAttribute('readonly', '');
      tmp.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.appendChild(tmp);
      tmp.select();
      const ok = document.execCommand('copy');
      tmp.remove();
      return ok;
    }
  }

  // Top-level accordion sections (About, Work)
  const accordions = [...document.querySelectorAll('.accordion')];

  function setAccordion(section, open) {
    const trigger = section.querySelector('.acc-trigger');
    const panel = section.querySelector('.acc-panel');
    if (!trigger || !panel) return;
    trigger.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('is-open', open);
    panel.setAttribute('aria-hidden', String(!open));
    if (open) {
      panel.removeAttribute('inert');
    } else {
      panel.setAttribute('inert', '');
    }
  }

  accordions.forEach(section => {
    const trigger = section.querySelector('.acc-trigger');
    if (!trigger) return;
    trigger.addEventListener('click', () => {
      const currentlyOpen = trigger.getAttribute('aria-expanded') === 'true';
      setAccordion(section, !currentlyOpen);
    });
  });

  function openTarget(hash, scroll) {
    const id = (hash || '').replace(/^#/, '');
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    if (target.classList.contains('accordion')) {
      setAccordion(target, true);
    }
    if (scroll) {
      target.scrollIntoView({ behavior: quiet.matches ? 'auto' : 'smooth', block: 'start' });
    }
  }

  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const hash = link.getAttribute('href');
      if (!hash) return;
      event.preventDefault();
      if (location.hash !== hash) {
        history.pushState(null, '', hash);
      }
      openTarget(hash, true);
      const target = document.getElementById(hash.slice(1));
      if (!target) return;
      const focusable = target.querySelector('.acc-trigger, input, a, button') || target;
      if (focusable === target) target.tabIndex = -1;
      focusable.focus({ preventScroll: true });
    });
  });

  window.addEventListener('popstate', () => {
    if (location.hash) openTarget(location.hash, true);
  });

  if (location.hash) {
    openTarget(location.hash, true);
  }

  // Project case rows + laptop display + Architectural X-Ray Blueprint switcher
  const cases = [...document.querySelectorAll('.case')];
  const laptop = document.querySelector('.laptop');
  const screenImg = laptop ? laptop.querySelector('.screen-frame img') : null;
  const capTitle = laptop ? laptop.querySelector('.cap-title') : null;
  const capMeta = laptop ? laptop.querySelector('.cap-meta') : null;
  const capNote = laptop ? laptop.querySelector('.cap-note') : null;
  const laptopLabel = laptop ? laptop.querySelector('.laptop-label') : null;
  const enlargeBtn = laptop ? laptop.querySelector('.enlarge') : null;
  const blueprint = laptop ? laptop.querySelector('.screen-blueprint') : null;
  const bpTag = blueprint ? blueprint.querySelector('.bp-tag') : null;
  const bpTitle = blueprint ? blueprint.querySelector('.bp-title') : null;
  const bpFlow = blueprint ? blueprint.querySelector('.bp-flow') : null;
  const bpProofs = blueprint ? blueprint.querySelector('.bp-proofs') : null;
  const bpStack = blueprint ? blueprint.querySelector('.bp-stack') : null;
  const modeBtns = laptop ? [...laptop.querySelectorAll('.mode-switch button')] : [];

  function setCaseOpen(item, open) {
    const trigger = item.querySelector('.case-trigger');
    const panel = item.querySelector('.case-panel');
    item.classList.toggle('is-open', open);
    if (trigger) trigger.setAttribute('aria-expanded', String(open));
    if (panel) {
      panel.classList.toggle('is-open', open);
      panel.setAttribute('aria-hidden', String(!open));
      if (open) panel.removeAttribute('inert');
      else panel.setAttribute('inert', '');
    }
  }

  function renderBlueprint(item) {
    if (!blueprint || !item) return;
    const { title, tag, flow, stack, proof1, proof2 } = item.dataset;
    if (bpTag) bpTag.textContent = tag || '';
    if (bpTitle) bpTitle.textContent = title || '';
    if (bpStack) bpStack.textContent = stack || '';
    if (bpFlow) {
      bpFlow.textContent = '';
      (flow || '').split('|').filter(Boolean).forEach((step, idx) => {
        const node = document.createElement('div');
        node.className = 'bp-node' + (idx === 2 ? ' is-core' : '');
        const num = document.createElement('span');
        num.className = 'bp-step';
        num.textContent = '0' + (idx + 1);
        const label = document.createElement('span');
        label.textContent = step.trim();
        node.append(num, label);
        bpFlow.appendChild(node);
      });
    }
    if (bpProofs) {
      bpProofs.textContent = '';
      [proof1, proof2].filter(Boolean).forEach(text => {
        const li = document.createElement('li');
        li.textContent = text;
        bpProofs.appendChild(li);
      });
    }
  }

  function setLaptopMode(mode) {
    if (!laptop) return;
    const next = mode === 'arch' ? 'arch' : 'ui';
    laptop.dataset.mode = next;
    modeBtns.forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === next));
    });
    if (blueprint) {
      blueprint.setAttribute('aria-hidden', String(next !== 'arch'));
    }
  }

  modeBtns.forEach(btn => {
    btn.addEventListener('click', () => setLaptopMode(btn.dataset.mode));
  });

  function activateCase(item, animate = true) {
    cases.forEach(other => setCaseOpen(other, other === item));
    if (!laptop || !screenImg) return;
    const { kind, screen, alt, title, meta, note } = item.dataset;
    laptop.dataset.kind = kind || 'site';
    screenImg.src = 'assets/' + screen;
    screenImg.alt = alt || '';
    if (capTitle) capTitle.textContent = title || '';
    if (capMeta) capMeta.textContent = meta || '';
    if (capNote) capNote.textContent = note || '';
    if (laptopLabel) laptopLabel.textContent = alt || '';
    renderBlueprint(item);
    if (animate && !quiet.matches) {
      const frame = laptop.querySelector('.screen-frame');
      if (frame) {
        frame.animate(
          [
            { clipPath: 'inset(0 0 100% 0)', transform: 'scale(1.03)' },
            { clipPath: 'inset(0 0 0 0)', transform: 'scale(1)' }
          ],
          { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
        );
      }
      const cap = laptop.querySelector('.screen-caption');
      if (cap && (kind === 'mobile' || kind === 'schedule')) {
        [...cap.children].forEach((el, idx) => {
          el.animate(
            [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }],
            { duration: 280, delay: idx * 35, fill: 'both', easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
        });
      }
    }
  }

  const initialCase = cases.find(c => c.classList.contains('is-open')) || cases[0];
  if (initialCase) activateCase(initialCase, false);

  cases.forEach(item => {
    const trigger = item.querySelector('.case-trigger');
    if (!trigger) return;
    trigger.addEventListener('click', () => {
      if (item.classList.contains('is-open')) return;
      activateCase(item, true);
    });
  });

  // Lightbox viewer
  const viewer = document.querySelector('.viewer');
  if (viewer && enlargeBtn && screenImg) {
    const viewerTitle = viewer.querySelector('#viewer-title');
    const viewerImg = viewer.querySelector('.viewer-body img');
    const viewerClose = viewer.querySelector('.viewer-close');
    let lastTrigger = null;

    enlargeBtn.addEventListener('click', () => {
      lastTrigger = enlargeBtn;
      viewerTitle.textContent = screenImg.alt;
      viewerImg.src = screenImg.src;
      viewerImg.alt = screenImg.alt;
      viewer.showModal();
      viewerClose.focus();
    });

    const closeViewer = () => {
      viewer.close();
      if (lastTrigger) lastTrigger.focus();
    };

    viewerClose.addEventListener('click', closeViewer);
    viewer.addEventListener('click', e => {
      if (e.target === viewer) closeViewer();
    });
    viewer.addEventListener('cancel', () => {
      if (lastTrigger) requestAnimationFrame(() => lastTrigger.focus());
    });
  }

  // Copy email button
  const copyBtn = document.querySelector('.copy-email');
  if (copyBtn) {
    const copyState = copyBtn.querySelector('.copy-state');
    let copyTimer = 0;
    copyBtn.addEventListener('click', async () => {
      const copied = await copyText(copyBtn.dataset.email || '');
      if (copyState) copyState.textContent = copied ? 'Скопировано' : 'Нажмите Ctrl+C';
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        if (copyState) copyState.textContent = '';
      }, 2200);
    });
  }

  // 3-Click Telegram Brief Builder
  const form = document.querySelector('.contact-form');
  if (form) {
    const topicChips = [...form.querySelectorAll('.topic-chip')];
    const personInput = form.querySelector('input[name="person"]');
    const messageInput = form.querySelector('input[name="message"], textarea[name="message"]');
    const copyBriefBtn = form.querySelector('.copy-brief');
    const mailLink = form.querySelector('.btn-mail');
    const status = form.querySelector('.status');
    let activeTopic = topicChips.find(c => c.getAttribute('aria-pressed') === 'true')?.dataset.topic || 'Сайт / лендинг';

    function buildBriefText() {
      const person = (personInput?.value || '').trim();
      const message = (messageInput?.value || '').trim();
      return `Привет, Тимофей! Задача: ${activeTopic}.\n${message || 'Хочу обсудить проект.'}${person ? '\n- ' + person : ''}`;
    }

    function syncMailHref() {
      if (!mailLink) return;
      const person = (personInput?.value || '').trim();
      const subject = `Задача (${activeTopic})` + (person ? `: ${person}` : '');
      mailLink.href = `mailto:titbob000@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildBriefText())}`;
    }

    topicChips.forEach(chip => {
      chip.addEventListener('click', () => {
        activeTopic = chip.dataset.topic || activeTopic;
        topicChips.forEach(other => other.setAttribute('aria-pressed', String(other === chip)));
        syncMailHref();
      });
    });

    personInput?.addEventListener('input', syncMailHref);
    messageInput?.addEventListener('input', syncMailHref);
    syncMailHref();

    form.addEventListener('submit', e => {
      e.preventDefault();
      const person = (personInput?.value || '').trim();
      const message = (messageInput?.value || '').trim();
      if (!person || !message) {
        status.textContent = 'Укажите имя и пару слов о задаче.';
        (person ? messageInput : personInput)?.focus();
        return;
      }
      const text = buildBriefText();
      const tgUrl = `https://t.me/becarefulx?text=${encodeURIComponent(text)}`;
      form.dataset.lastTgUrl = tgUrl;
      const win = window.open(tgUrl, '_blank', 'noopener,noreferrer');
      status.textContent = win
        ? 'Открыл Telegram с готовым брифом.'
        : 'Если вкладка не открылась, скопируйте бриф или нажмите @becarefulx.';
    });

    copyBriefBtn?.addEventListener('click', async () => {
      const copied = await copyText(buildBriefText());
      status.textContent = copied ? 'Бриф скопирован в буфер.' : 'Выделите и скопируйте текст вручную.';
    });
  }

  // Emberform smooth crystal cursor + 1px divider light caustics on fine-pointer desktop
  const cursor = document.querySelector('.cursor');
  const causticEls = [...document.querySelectorAll('.legend, .accordion, .contact')];
  let cx = 0, cy = 0, tx = 0, ty = 0, lastX = 0, lastY = 0;
  let cursorRaf = 0, causticRaf = 0, lastTime = 0;

  function clearCaustics() {
    causticEls.forEach(el => el.style.setProperty('--caustic', '0'));
  }

  function updateCaustics() {
    causticRaf = 0;
    if (!fine.matches || quiet.matches) {
      clearCaustics();
      return;
    }
    causticEls.forEach(el => {
      const rect = el.getBoundingClientRect();
      const dist = Math.abs(lastY - rect.top);
      if (dist < 180) {
        el.style.setProperty('--mx', (lastX - rect.left).toFixed(1) + 'px');
        el.style.setProperty('--caustic', (1 - dist / 180).toFixed(3));
      } else {
        el.style.setProperty('--caustic', '0');
      }
    });
  }

  function tickCursor(now) {
    cursorRaf = 0;
    const dt = lastTime ? Math.min(48, now - lastTime) : 16;
    lastTime = now;
    const mix = 1 - Math.exp(-dt / 18);
    cx += (tx - cx) * mix;
    cy += (ty - cy) * mix;
    if (cursor) {
      // Translate uses independent CSS property so rotate(45deg) and scale() pivot around cursor center
      cursor.style.translate = `${cx.toFixed(1)}px ${cy.toFixed(1)}px`;
    }
    if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.15) {
      cursorRaf = requestAnimationFrame(tickCursor);
    }
  }

  document.addEventListener('pointermove', e => {
    lastX = e.clientX;
    lastY = e.clientY;
    if (!fine.matches || quiet.matches || e.pointerType !== 'mouse') {
      if (cursor) cursor.style.display = 'none';
      clearCaustics();
      return;
    }
    tx = e.clientX;
    ty = e.clientY;
    if (cursor) {
      const overLens = e.target.closest('.anchors a');
      const overInteractive = e.target.closest('a, button, summary');
      cursor.classList.toggle('is-lens', Boolean(overLens));
      cursor.classList.toggle('is-interactive', Boolean(overInteractive && !overLens));
      if (cursor.style.display !== 'block') {
        cx = tx;
        cy = ty;
        cursor.style.translate = `${cx.toFixed(1)}px ${cy.toFixed(1)}px`;
        cursor.style.display = 'block';
      }
      if (!cursorRaf) {
        lastTime = performance.now() - 16;
        cursorRaf = requestAnimationFrame(tickCursor);
      }
    }
    if (!causticRaf) {
      causticRaf = requestAnimationFrame(updateCaustics);
    }
  }, { passive: true });

  if (cursor) {
    document.addEventListener('pointerdown', () => cursor.classList.add('is-pressed'), { passive: true });
    document.addEventListener('pointerup', () => cursor.classList.remove('is-pressed'), { passive: true });
  }

  document.documentElement.addEventListener('pointerleave', () => {
    if (cursor) {
      cursor.style.display = 'none';
      cursor.classList.remove('is-pressed');
    }
    clearCaustics();
  });

  // Subtle scroll-linked mineral parallax in About and Contact
  const driftEls = [...document.querySelectorAll('.mineral-cut, .fragments')];
  if (driftEls.length) {
    let scrollRaf = 0;
    const updateDrift = () => {
      scrollRaf = 0;
      if (quiet.matches) {
        driftEls.forEach(el => el.style.setProperty('--scroll-y', '0px'));
        return;
      }
      const vh = window.innerHeight || 900;
      driftEls.forEach((el, i) => {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) return;
        const centerOffset = (rect.top + rect.height * 0.5 - vh * 0.5) / vh;
        const shift = Math.max(-14, Math.min(14, centerOffset * (i ? -16 : 16)));
        el.style.setProperty('--scroll-y', `${shift.toFixed(1)}px`);
      });
    };
    const scheduleDrift = () => {
      if (!scrollRaf) scrollRaf = requestAnimationFrame(updateDrift);
    };
    window.addEventListener('scroll', scheduleDrift, { passive: true });
    window.addEventListener('resize', scheduleDrift, { passive: true });
    quiet.addEventListener('change', updateDrift);
    updateDrift();
  }
})();

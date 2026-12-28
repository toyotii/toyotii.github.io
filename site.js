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
      return false;
    }
  }

  // Smooth anchor scrolling across open sections
  function openTarget(hash, scroll) {
    const id = (hash || '').replace(/^#/, '');
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    if (scroll) {
      target.scrollIntoView({ behavior: quiet.matches ? 'auto' : 'smooth', block: 'start' });
    }
  }

  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      let hash = link.getAttribute('href');
      const selected = cards.findIndex(card => caseHash(card) === hash);
      if (selected !== -1) goToProject(selected, 1, false);
      if (hash === '#work' && cards.length) hash = caseHash(cards[activeIndex]);
      if (!hash) return;
      event.preventDefault();
      if (link.dataset.selectTopic) {
        const chip = document.querySelector(`.topic-chip[data-topic="${link.dataset.selectTopic}"]`);
        if (chip) chip.click();
        const card = link.closest('.case-card');
        if (card) {
          if (location.hash !== caseHash(card)) history.pushState(null, '', caseHash(card));
          setReference(card);
        }
      }
      if (location.hash !== hash) {
        history.pushState(null, '', hash);
      }
      const id = hash.startsWith('#work/') ? 'work' : hash.slice(1);
      if (link.dataset.selectTopic) {
        form.scrollIntoView({ behavior: quiet.matches ? 'auto' : 'smooth', block: 'start' });
      } else openTarget('#' + id, true);
      const target = document.getElementById(id);
      if (!target) return;
      const focusable = (link.dataset.selectTopic && target.querySelector('[name="person"]'))
        || (id === 'work' && document.getElementById('work-heading'))
        || target.querySelector('input, button, a') || target;
      if (focusable === target) target.tabIndex = -1;
      focusable.focus({ preventScroll: true });
    });
  });

  // Horizontal Project Carousel + Laptop Showcase + Architectural Blueprint
  const workSection = document.getElementById('work');
  const cards = [...document.querySelectorAll('.case-card')];
  const dots = [...document.querySelectorAll('.car-dot')];
  const caseTabs = [...document.querySelectorAll('.case-tab')];
  const prevBtn = document.querySelector('.car-prev');
  const nextBtn = document.querySelector('.car-next');
  const carCount = document.querySelector('.car-count');
  const caseHash = card => '#work/' + card.dataset.case;
  const share = document.querySelector('.case-share');
  const manualLink = document.getElementById('manual-link');
  const reference = document.querySelector('.brief-reference');
  const manualBrief = document.getElementById('manual-brief');

  function setReference(card) {
    reference.hidden = !card;
    reference.querySelector('span').textContent = card ? 'Пример: ' + card.querySelector('h3').textContent : '';
    manualBrief.hidden = true;
    manualBrief.value = '';
    form.querySelector('.status').textContent = '';
  }

  function selectForCopy(field, text) {
    field.value = text;
    field.hidden = false;
    field.focus();
    field.select();
  }
  const laptop = document.querySelector('.laptop');
  const laptopStage = laptop ? laptop.querySelector('.laptop-stage') : null;
  const caseStage = document.querySelector('.case-stage');
  const screenImg = laptop ? laptop.querySelector('.screen-frame img') : null;
  const capTitle = laptop ? laptop.querySelector('.cap-title') : null;
  const capMeta = laptop ? laptop.querySelector('.cap-meta') : null;
  const capNote = laptop ? laptop.querySelector('.cap-note') : null;
  const enlargeBtn = laptop ? laptop.querySelector('.enlarge') : null;
  const blueprint = laptop ? laptop.querySelector('.screen-blueprint') : null;
  const bpTag = blueprint ? blueprint.querySelector('.bp-tag') : null;
  const bpTitle = blueprint ? blueprint.querySelector('.bp-title') : null;
  const bpFlow = blueprint ? blueprint.querySelector('.bp-flow') : null;
  const bpProofs = blueprint ? blueprint.querySelector('.bp-proofs') : null;
  const bpStack = blueprint ? blueprint.querySelector('.bp-stack') : null;
  const modeBtns = laptop ? [...laptop.querySelectorAll('.mode-switch button')] : [];

  let activeIndex = Math.max(0, cards.findIndex(c => c.classList.contains('is-active')));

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

  function goToProject(nextIndex, direction = 1, animate = true) {
    if (!cards.length) return;
    const len = cards.length;
    const idx = ((nextIndex % len) + len) % len;
    const item = cards[idx];
    if (animate && location.hash !== caseHash(item)) history.pushState(null, '', caseHash(item));
    activeIndex = idx;
    manualLink.hidden = true;
    share.textContent = 'Скопировать ссылку';
    const warning = document.getElementById('case-warning');
    if (warning) warning.hidden = true;

    cards.forEach((c, i) => c.classList.toggle('is-active', i === idx));
    for (const group of [dots, caseTabs]) {
      group.forEach((tab, i) => {
        tab.setAttribute('aria-selected', String(i === idx));
        tab.tabIndex = i === idx ? 0 : -1;
      });
    }
    if (carCount) carCount.textContent = `${idx + 1} / ${len}`;

    if (laptop && screenImg) {
      const { kind, screen, alt, title, meta, note } = item.dataset;
      laptop.dataset.kind = kind || 'site';
      screenImg.src = 'assets/' + screen;
      screenImg.alt = alt || '';
      if (capTitle) capTitle.textContent = title || '';
      if (capMeta) capMeta.textContent = meta || '';
      if (capNote) capNote.textContent = note || '';
      renderBlueprint(item);
    }

    if (animate && !quiet.matches) {
      const shift = direction >= 0 ? 18 : -18;
      item.animate(
        [{ opacity: 0, transform: `translateX(${shift}px)` }, { opacity: 1, transform: 'translateX(0)' }],
        { duration: 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
      const frame = laptop ? laptop.querySelector('.screen-frame') : null;
      if (frame) {
        const clipStart = direction >= 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)';
        frame.animate(
          [
            { clipPath: clipStart, transform: 'scale(1.02)' },
            { clipPath: 'inset(0 0 0 0)', transform: 'scale(1)' }
          ],
          { duration: 340, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
        );
      }
      const cap = laptop ? laptop.querySelector('.screen-caption') : null;
      const kind = item.dataset.kind;
      if (cap && (kind === 'mobile' || kind === 'schedule')) {
        [...cap.children].forEach((el, k) => {
          el.animate(
            [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }],
            { duration: 260, delay: k * 35, fill: 'both', easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
        });
      }
    }
  }

  if (cards.length) {
    function restoreProject() {
      const idx = cards.findIndex(card => caseHash(card) === location.hash);
      if (idx !== -1 || location.hash === '#work' || location.hash.startsWith('#work/')) {
        goToProject(Math.max(0, idx), 1, false);
        const warning = document.getElementById('case-warning');
        if (warning) warning.hidden = idx !== -1 || location.hash === '#work';
        openTarget('#work', true);
      } else if (location.hash) openTarget(location.hash, true);
    }
    goToProject(activeIndex, 1, false);
    restoreProject();
    window.addEventListener('hashchange', restoreProject);

    share.addEventListener('click', async () => {
      const card = cards[activeIndex];
      const url = location.origin + location.pathname + caseHash(card);
      const copied = await copyText(url);
      if (cards[activeIndex] !== card) return;
      share.textContent = copied ? 'Ссылка скопирована' : 'Скопируйте ссылку';
      manualLink.hidden = true;
      if (!copied) selectForCopy(manualLink, url);
    });
    prevBtn?.addEventListener('click', () => goToProject(activeIndex - 1, -1, true));
    nextBtn?.addEventListener('click', () => goToProject(activeIndex + 1, 1, true));
    dots.forEach((dot, i) => {
      dot.addEventListener('click', () => {
        if (i === activeIndex) return;
        goToProject(i, i > activeIndex ? 1 : -1, true);
      });
    });
    caseTabs.forEach((tab, i) => {
      tab.addEventListener('click', () => {
        if (i === activeIndex) return;
        goToProject(i, i > activeIndex ? 1 : -1, true);
      });
    });

    workSection?.addEventListener('keydown', e => {
      const group = dots.includes(e.target) ? dots : caseTabs;
      if (!group.includes(e.target)) return;
      const next = { ArrowLeft: activeIndex - 1, ArrowRight: activeIndex + 1, Home: 0, End: cards.length - 1 }[e.key];
      if (!Number.isInteger(next)) return;
      e.preventDefault();
      goToProject(next, next < activeIndex ? -1 : 1);
      group[activeIndex].focus({ preventScroll: true });
    });

    // Touch horizontal swipe without blocking vertical page scroll
    [laptopStage, caseStage].forEach(area => {
      if (!area) return;
      let startX = 0, startY = 0;
      area.addEventListener('touchstart', e => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }, { passive: true });
      area.addEventListener('touchend', e => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          goToProject(activeIndex + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1, true);
        }
      }, { passive: true });
    });
  }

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
      if (!copied && copyBtn.querySelector('span')) {
        const selection = window.getSelection();
        selection?.selectAllChildren(copyBtn.querySelector('span'));
      }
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
      return `Привет, Тимофей! Задача: ${activeTopic}.\n${reference.hidden ? '' : reference.querySelector('span').textContent + '\n'}${message || 'Хочу обсудить проект.'}${person ? '\n- ' + person : ''}`;
    }

    function syncMailHref() {
      if (!mailLink) return;
      const person = (personInput?.value || '').trim();
      const subject = `Задача (${activeTopic})` + (person ? `: ${person}` : '');
      mailLink.href = `mailto:titbob000@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildBriefText())}`;
    }

    reference.querySelector('button').addEventListener('click', () => {
      setReference(null);
      syncMailHref();
      messageInput.focus();
    });
    form.addEventListener('input', () => {
      manualBrief.hidden = true;
      manualBrief.value = '';
      status.textContent = '';
    });
    topicChips.forEach(chip => {
      chip.addEventListener('click', () => {
        if (activeTopic !== chip.dataset.topic) setReference(null);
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
      window.open(tgUrl, '_blank', 'noopener,noreferrer');
      status.textContent = 'Если Telegram не открылся, скопируйте текст брифа.';
    });

    copyBriefBtn?.addEventListener('click', async () => {
      const text = buildBriefText();
      const copied = await copyText(text);
      if (text !== buildBriefText()) return;
      manualBrief.hidden = true;
      if (!copied) selectForCopy(manualBrief, text);
      status.textContent = copied ? 'Текст скопирован в буфер.' : 'Выделите и скопируйте текст вручную.';
    });
  }

  // Emberform smooth crystal cursor + 1px divider light caustics on fine-pointer desktop
  const cursor = document.querySelector('.cursor');
  const causticEls = [...document.querySelectorAll('.legend, .section-block, .contact')];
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

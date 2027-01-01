(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- строки, которые рендерит JS ---------- */
  const T = {
    ru: {
      from: 'от {sum}', currency: 'сум', min: 'мин', hour: 'ч', session: 'процедура',
      hint_body_all: 'Совет: «Всё тело» выйдет дешевле — экономия {sum}',
      hint_included: '«Всё тело» уже включает остальные выбранные зоны',
      other_device: 'На {device} эти же зоны — {sum}',
      dev_alex_case: 'Candela', dev_diode_case: 'HairBoss',
      no_discount: 'Без скидки', you_save: 'выгода'
    },
    uz: {
      from: '{sum} dan', currency: 'so‘m', min: 'daq', hour: 'soat', session: 'muolaja',
      hint_body_all: 'Maslahat: «Butun tana» arzonroq — {sum} tejaysiz',
      hint_included: '«Butun tana» boshqa tanlangan zonalarni ham o‘z ichiga oladi',
      other_device: 'Shu zonalar {device} apparatida — {sum}',
      dev_alex_case: 'Candela', dev_diode_case: 'HairBoss',
      no_discount: 'Chegirmasiz', you_save: 'foyda'
    }
  };

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* noop */ } }
  };

  // ?lang=uz|ru в ссылке (например, из рекламы) важнее сохранённого выбора
  const urlLang = new URLSearchParams(location.search).get('lang');
  let lang = (urlLang === 'uz' || urlLang === 'ru' ? urlLang : store.get('lh-lang')) === 'uz' ? 'uz' : 'ru';
  const t = (k) => T[lang][k];
  const fmt = (n) => n.toLocaleString('ru-RU').replace(/ /g, ' ');
  const money = (n) => fmt(n) + ' ' + t('currency');
  const tpl = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
  const zoneName = (k) => LH.zones[k][lang];
  const { esc, visible } = LHContent;
  const base = LHContent.snapshot(LH); // исходные данные: правки из панели каждый раз накладываются на них
  // панель открывает сайт внутри себя как предпросмотр: /?edit=1
  const editing = (() => {
    try { return new URLSearchParams(location.search).has('edit') && window.parent !== window && window.parent.location.origin === location.origin; } catch (e) { return false; }
  })();

  /* ---------- ссылки ---------- */
  $$('.js-book').forEach((a) => { if (a.getAttribute('href') === '#') a.href = LH.links.booking; });

  // есть бот — запись и сертификат ведут сразу в нужный раздел бота
  if (LH.links.bot) {
    const botLink = (start) => `https://t.me/${LH.links.bot}?start=${start}`;
    $$('.js-book').forEach((a) => { a.href = botLink('book'); });
    $$('.js-cert').forEach((a) => { a.href = botLink('cert'); });
    $$('[data-bot]').forEach((a) => {
      a.href = botLink(a.dataset.bot);
      a.target = '_blank';
      a.rel = 'noopener';
      // «Позвонить» в Самарканде становится «Записаться» — берём подпись у соседних кнопок
      if (a.dataset.i18n === 'br_call') {
        a.innerHTML = $('[data-i18n="br_book"]').innerHTML;
        a.dataset.i18n = 'br_book';
      }
    });
  }

  /* ---------- Google Реклама: заявки как конверсии ---------- */
  // сам тег Google стоит в <head> index.html; здесь только отправка заявок
  if (LH.ads && LH.ads.id && typeof window.gtag === 'function') {
    const kindOf = (a) => {
      if (a.matches('.js-cert') || a.dataset.bot === 'cert') return 'cert';
      if (a.matches('.js-book') || /^book/.test(a.dataset.bot || '')) return 'book';
      if (/^tel:/.test(a.getAttribute('href') || '')) return 'call';
      if (a.matches('.js-tg, .js-ig')) return 'chat';
      return null;
    };
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      const kind = a && kindOf(a);
      const label = kind && LH.ads.labels[kind];
      if (label) window.gtag('event', 'conversion', { send_to: `${LH.ads.id}/${label}` });
    });
  }

  /* ---------- i18n ---------- */
  const ruBase = { ...LH.ruExtra };
  $$('[data-i18n]').forEach((el) => { if (!(el.dataset.i18n in ruBase)) ruBase[el.dataset.i18n] = el.innerHTML; });
  ruBase.seo_title = esc(document.title);
  ruBase.seo_desc = esc($('meta[name="description"]').content);
  let ruDict = ruBase;
  // текст на текущем языке; нет перевода — русский
  const label = (k) => (lang === 'uz' && LH.uz[k] != null ? LH.uz[k] : ruDict[k]);

  function applyLang() {
    document.documentElement.lang = lang;
    $$('[data-i18n]').forEach((el) => {
      const val = label(el.dataset.i18n);
      if (val != null && el.innerHTML !== val) el.innerHTML = val;
    });
    $$('.lang__btn').forEach((b) => b.classList.toggle('is-active', b.dataset.lang === lang));
    renderFrom();
    renderFilters();
    renderZones();
    renderSummary();
    renderPrep();
    renderContra();
    renderFaq();
    renderGrowth(growthShown);
    renderResults();
    renderPromo();
    if (quiz.done) showQuizResult();
    requestAnimationFrame(updateSegs);
  }

  $$('.lang__btn').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.lang === lang) return;
    lang = b.dataset.lang;
    store.set('lh-lang', lang);
    applyLang();
  }));

  /* ---------- цены «от» ---------- */
  function minPrice(device) {
    return Math.min(...['women', 'men'].flatMap((s) => visible(LH.prices[s][device]).map((r) => r[2])));
  }
  function renderFrom() {
    $$('.js-from').forEach((el) => {
      const sum = `<b>${fmt(minPrice(el.dataset.device))}</b>`;
      el.innerHTML = lang === 'uz'
        ? `${sum} ${t('currency')} dan`
        : `от ${sum} ${t('currency')}`;
    });
  }

  /* ---------- калькулятор ---------- */
  const calc = { sex: 'women', device: 'alex', filter: 'all', selected: new Set() };
  const groupOrder = LH.groups.map((g) => g.id).filter((id) => id !== 'all');

  const currentList = () => visible(LH.prices[calc.sex][calc.device]);
  const priceMap = (sex, device) => new Map(visible(LH.prices[sex][device]).map((r) => [r[0], r]));
  // прайс-листы студии (Candela / DEKA) идут со своими разделами — 5-й элемент строки
  const groupOf = (row) => row[4] || LH.zones[row[0]].g;
  const isSheet = () => currentList().some((r) => r[4]);
  const groupsFor = () => (isSheet() ? [LH.groups[0], ...LH.sheetGroups] : LH.groups);

  function renderFilters() {
    const list = currentList();
    const byKey = new Map(list.map((r) => [r[0], groupOf(r)]));
    const sel = [...calc.selected].filter((k) => byKey.has(k));
    const wrap = $('.js-filters');
    wrap.innerHTML = groupsFor()
      .filter((g) => g.id === 'all' || list.some((r) => groupOf(r) === g.id))
      .map((g) => {
        const n = g.id === 'all' ? sel.length : sel.filter((k) => byKey.get(k) === g.id).length;
        return `<button type="button" role="tab" class="filter${calc.filter === g.id ? ' is-active' : ''}" data-g="${g.id}">${g[lang]}${n ? `<sup>${n}</sup>` : ''}</button>`;
      }).join('');
    const note = $('.js-calc-note');
    note.hidden = !isSheet();
    note.innerHTML = label(calc.sex === 'men' ? 'men_note' : 'sale_note');
  }

  function fmtTime(m) {
    if (!m) return '—';
    const h = Math.floor(m / 60), r = m % 60;
    return (h ? `${h} ${t('hour')} ` : '') + (r ? `${r} ${t('min')}` : '').trim();
  }

  function renderZones() {
    let list = currentList().filter((r) => calc.filter === 'all' || groupOf(r) === calc.filter);
    const sheet = isSheet();
    if (!sheet) {
      // диод: по разделам, «Всё тело» первым
      list = list.slice().sort((a, b) => groupOrder.indexOf(groupOf(a)) - groupOrder.indexOf(groupOf(b)));
      list.sort((a, b) => (b[0] === 'body_all') - (a[0] === 'body_all'));
    }
    const groupName = (id) => (LH.sheetGroups.find((g) => g.id === id) || {})[lang];

    // прайс-лист студии — одной колонкой, как на листе
    $('.js-zones').classList.toggle('calc__list--single', sheet);
    let prevGroup = null;
    $('.js-zones').innerHTML = list.map(([key, mins, price, old, group]) => {
      const on = calc.selected.has(key);
      const complex = key === 'body_all';
      // заголовки разделов, как в прайсе студии
      const head = sheet && calc.filter === 'all' && group !== prevGroup && group !== 'complex'
        ? `<p class="zone-group">${groupName(group)}</p>` : '';
      prevGroup = group;
      return `${head}<button type="button" role="listitem" class="zone${on ? ' is-on' : ''}${complex ? ' zone--complex' : ''}" data-key="${key}" aria-pressed="${on}">
        <span class="zone__check"></span>
        <span class="zone__name">${zoneName(key)}${mins ? `<span class="zone__time">≈ ${fmtTime(mins)}</span>` : ''}</span>
        <span class="zone__price">${old ? `<s>${fmt(old)}</s>` : ''}${money(price)}</span>
      </button>`;
    }).join('');
  }

  function renderSummary() {
    const map = priceMap(calc.sex, calc.device);
    const keys = [...calc.selected].filter((k) => map.has(k));
    const total = keys.reduce((s, k) => s + map.get(k)[2], 0);
    // у части мужских зон время не указано — тогда общее время не показываем
    const mins = keys.every((k) => map.get(k)[1]) ? keys.reduce((s, k) => s + map.get(k)[1], 0) : 0;

    $('.js-count-sel').textContent = keys.length;
    $('.js-sel-chips').innerHTML = keys.map((k) => `<li>${zoneName(k)}<button type="button" data-key="${k}" aria-label="×">✕</button></li>`).join('');
    $('.js-empty').hidden = keys.length > 0;
    $('.js-time').textContent = fmtTime(mins);

    const totalEl = $('.js-total');
    const newTotal = money(total);
    if (totalEl.textContent !== newTotal) {
      totalEl.textContent = newTotal;
    }

    // на мобильном итог виден в нижней панели
    const barLabel = label('bar_book');
    $('.mbar__book').innerHTML = keys.length ? `${barLabel} · ${fmt(total)}` : barLabel;

    // подсказки
    const hint = $('.js-hint');
    const all = map.get('body_all');
    hint.hidden = true;
    if (all && !calc.selected.has('body_all') && total > all[2]) {
      hint.textContent = tpl(t('hint_body_all'), { sum: money(total - all[2]) });
      hint.hidden = false;
    } else if (calc.selected.has('body_all') && keys.length > 1) {
      hint.textContent = t('hint_included');
      hint.hidden = false;
    }

    // сравнение с другим аппаратом
    const alt = $('.js-alt');
    alt.hidden = true;
    if (keys.length && keys.every((k) => map.get(k)[3])) {
      const old = keys.reduce((s, k) => s + map.get(k)[3], 0);
      alt.innerHTML = `${t('no_discount')}: <s>${money(old)}</s> · ${t('you_save')} <b>${money(old - total)}</b>`;
      alt.hidden = false;
      return;
    }
    const otherDev = calc.device === 'diode' ? 'alex' : 'diode';
    const other = priceMap(calc.sex, otherDev);
    if (keys.length && other.size && keys.every((k) => other.has(k))) {
      const sum = keys.reduce((s, k) => s + other.get(k)[2], 0);
      alt.innerHTML = tpl(t('other_device'), { device: t(`dev_${otherDev}_case`), sum: `<b>${money(sum)}</b>` });
      alt.hidden = false;
    }
  }

  function updateSegs() {
    $$('.seg').forEach((seg) => {
      const active = $('.seg__btn.is-active', seg);
      const thumb = $('.seg__thumb', seg);
      if (!active || !thumb) return;
      thumb.style.width = active.offsetWidth + 'px';
      thumb.style.transform = `translateX(${active.offsetLeft}px)`;
    });
  }

  function markSeg(name) {
    $$(`.seg[data-seg="${name}"] .seg__btn`).forEach((b) => b.classList.toggle('is-active', b.dataset.val === calc[name]));
  }

  function setSeg(name, val) {
    calc[name] = val;
    // мужской прайс — Candela и HairBoss, без DEKA
    if (name === 'sex' && val === 'men' && calc.device === 'deka') calc.device = 'alex';
    if (name === 'device' && val === 'deka' && calc.sex === 'men') calc.sex = 'women';
    markSeg('sex');
    markSeg('device');
    $$('.seg[data-seg="device"] .seg__btn').forEach((b) => { b.hidden = calc.sex === 'men' && b.dataset.val === 'deka'; });
    const list = currentList();
    if (calc.filter !== 'all' && !list.some((r) => groupOf(r) === calc.filter)) calc.filter = 'all';
    updateSegs();
    renderFilters();
    renderZones();
    renderSummary();
  }

  $$('.seg').forEach((seg) => seg.addEventListener('click', (e) => {
    const b = e.target.closest('.seg__btn');
    if (b) setSeg(seg.dataset.seg, b.dataset.val);
  }));

  $('.js-filters').addEventListener('click', (e) => {
    const b = e.target.closest('.filter');
    if (!b) return;
    calc.filter = b.dataset.g;
    renderFilters();
    renderZones();
  });

  function toggleZone(key) {
    if (calc.selected.has(key)) calc.selected.delete(key); else calc.selected.add(key);
    const btn = $(`.zone[data-key="${key}"]`);
    if (btn) {
      const on = calc.selected.has(key);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on);
    }
    renderFilters();
    renderSummary();
  }

  $('.js-zones').addEventListener('click', (e) => {
    const z = e.target.closest('.zone');
    if (z) toggleZone(z.dataset.key);
  });
  $('.js-sel-chips').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) toggleZone(b.dataset.key);
  });
  $('.js-clear').addEventListener('click', () => {
    calc.selected.clear();
    renderFilters(); renderZones(); renderSummary();
  });

  $$('.js-goto-calc').forEach((a) => a.addEventListener('click', () => setSeg('device', a.dataset.device)));
  window.addEventListener('resize', updateSegs);

  /* ---------- тест ---------- */
  const quiz = { step: 0, answers: [], done: false, result: null };
  const steps = $$('.quiz__step');
  const backBtn = $('.js-quiz-back');

  function showStep(i) {
    quiz.step = i;
    steps.forEach((s) => s.classList.toggle('is-active', +s.dataset.step === i));
    $('.quiz__progress span').style.width = (i / 3) * 100 + '%';
    backBtn.hidden = i === 0 || i === 3;
  }

  // Каждый аппарат подходит под любые ответы, поэтому результат выдаём по очереди,
  // чтобы ни один из трёх не остался без внимания.
  const quizOrder = ['alex', 'deka', 'diode'];
  function nextQuizDevice() {
    let i = parseInt(store.get('lh-quiz'), 10);
    if (Number.isNaN(i)) i = Math.floor(Math.random() * quizOrder.length);
    store.set('lh-quiz', String((i + 1) % quizOrder.length));
    return quizOrder[i % quizOrder.length];
  }

  function showQuizResult() {
    $('.js-quiz-name').innerHTML = label(`name_${quiz.result}_s`);
    $('.js-quiz-why').innerHTML = label(`quiz_why_${quiz.result}`) + (quiz.answers[1] === 'light' ? ' ' + label('quiz_light') : '');
  }

  $$('.quiz__step .opt').forEach((o) => o.addEventListener('click', () => {
    quiz.answers[quiz.step] = o.dataset.val;
    if (quiz.step < 2) { showStep(quiz.step + 1); return; }
    quiz.result = nextQuizDevice();
    quiz.done = true;
    showQuizResult();
    showStep(3);
  }));
  backBtn.addEventListener('click', () => showStep(Math.max(0, quiz.step - 1)));
  $('.js-quiz-restart').addEventListener('click', () => { quiz.answers = []; quiz.done = false; showStep(0); });
  $('.js-quiz-go').addEventListener('click', () => setSeg('device', quiz.result));
  showStep(0);

  /* ---------- памятка ---------- */
  let prepIdx = 0;
  function renderPrep() {
    prepIdx = Math.min(prepIdx, LH.prep.length - 1);
    $('.js-prep-tabs').innerHTML = LH.prep.map((p, i) =>
      `<button type="button" role="tab" class="ttab${i === prepIdx ? ' is-active' : ''}" data-i="${i}" aria-selected="${i === prepIdx}"><i></i>${esc(p[lang])}</button>`).join('');
    const p = LH.prep[prepIdx];
    $('.js-prep-panel').innerHTML = `<h3>${esc(p[lang])}</h3><ul>${p.items[lang].map((x, i) => `<li style="animation-delay:${i * 60}ms">${esc(x)}</li>`).join('')}</ul>`;
  }
  $('.js-prep-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.ttab');
    if (!b) return;
    prepIdx = +b.dataset.i;
    renderPrep();
  });

  /* ---------- противопоказания и FAQ ---------- */
  function renderContra() {
    $('.js-contra').innerHTML = LH.contra[lang].map((x) => `<li>${esc(x)}</li>`).join('');
  }

  function renderFaq() {
    const openIdx = $$('.qa').findIndex((d) => d.open);
    $('.js-faq').innerHTML = LH.faq.map((f, i) => `
      <details class="qa"${i === (openIdx === -1 ? 0 : openIdx) ? ' open' : ''}>
        <summary>${esc(f.q[lang])}<span class="plus"></span></summary>
        <p class="qa__a">${esc(f.a[lang]).replace(/\n/g, '<br>')}</p>
      </details>`).join('');
  }
  $('.js-faq').addEventListener('toggle', (e) => {
    if (!e.target.open) return;
    $$('.qa').forEach((d) => { if (d !== e.target) d.open = false; });
  }, true);

  /* ---------- график курса ---------- */
  const growthVals = [100, 78, 60, 45, 32, 22, 14, 8];
  let growthShown = false;
  function renderGrowth(show) {
    $('.js-growth').innerHTML = growthVals.map((v, i) => `
      <div class="gbar">
        <b>${v}%</b>
        <div class="gbar__col" style="height:${show ? v * 0.78 : 0}%;transition-delay:${i * 90}ms"></div>
        <span>${i + 1}${lang === 'ru' ? '-я' : '-chi'}</span>
      </div>`).join('');
  }

  /* ---------- шапка, меню, навигация ---------- */
  const header = $('.header');
  const mbar = $('.mbar');
  const hero = $('.hero');
  function onScroll() {
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 20);
    mbar.classList.toggle('is-visible', y > hero.offsetHeight * 0.6);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const burger = $('.burger');
  function setMenu(open) {
    document.body.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', open);
    $('.mobile-menu').setAttribute('aria-hidden', !open);
    document.body.style.overflow = open ? 'hidden' : '';
  }
  burger.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
  $$('.mobile-menu a').forEach((a) => a.addEventListener('click', () => setMenu(false)));

  const navLinks = $$('.nav a');
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === '#' + en.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  $$('section[id]').forEach((s) => spy.observe(s));

  /* ---------- появление при скролле ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target;
      const sibs = $$(':scope > .reveal', el.parentElement);
      el.style.transitionDelay = Math.min(sibs.indexOf(el), 5) * 80 + 'ms';
      el.classList.add('is-in');
      io.unobserve(el);
      if (el.classList.contains('growth') && !growthShown) {
        growthShown = true;
        requestAnimationFrame(() => $$('.gbar__col').forEach((c, i) => { c.style.height = growthVals[i] * 0.78 + '%'; }));
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach((el) => io.observe(el));

  /* ---------- счётчики ---------- */
  const counters = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target, final = el.textContent.trim();
      counters.unobserve(el);
      if (!/^\d+([.,]\d+)?$/.test(final)) return; // в панели вписали не число
      const to = parseFloat(final.replace(',', '.')), dec = (final.split(/[.,]/)[1] || '').length;
      const start = performance.now(), dur = reduceMotion ? 1 : 1600;
      const tick = (now) => {
        const p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = (to * e).toFixed(dec).replace('.', ',');
        if (p < 1) requestAnimationFrame(tick); else el.innerHTML = label(el.dataset.i18n);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.6 });
  $$('.js-count').forEach((el) => counters.observe(el));

  /* ---------- до/после: карусель и просмотр на весь экран ---------- */
  const resTrack = $('.js-results');
  {
    const step = () => (resTrack.querySelector('.result') || resTrack).offsetWidth + 20;
    $('.js-res-prev').addEventListener('click', () => resTrack.scrollBy({ left: -step(), behavior: 'smooth' }));
    $('.js-res-next').addEventListener('click', () => resTrack.scrollBy({ left: step(), behavior: 'smooth' }));

    const lb = $('.js-lightbox');
    const lbImg = $('.js-lb-img');
    let cur = 0;
    const showAt = (i) => {
      cur = (i + LH.results.length) % LH.results.length;
      lbImg.src = LH.results[cur].full;
      lbImg.alt = LH.results[cur][lang];
    };
    resTrack.addEventListener('click', (e) => {
      const b = e.target.closest('.result__open');
      if (b) { showAt(+b.dataset.index); lb.showModal(); }
    });
    $('.js-lb-prev').addEventListener('click', () => showAt(cur - 1));
    $('.js-lb-next').addEventListener('click', () => showAt(cur + 1));
    $('.js-lb-close').addEventListener('click', () => lb.close());
    lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
    lb.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') showAt(cur - 1);
      if (e.key === 'ArrowRight') showAt(cur + 1);
    });
  }

  /* ---------- отзывы: официальный виджет Яндекс Карт (один на странице — два Яндекс не отрисовывает) ---------- */
  const yBox = $('.js-ywidget');
  if (yBox) {
    const setOrg = (org) => {
      let f = $('iframe', yBox);
      if (!f) {
        f = document.createElement('iframe');
        f.title = 'Отзывы Laser House на Яндекс Картах';
        f.addEventListener('load', () => yBox.classList.remove('is-loading'));
        yBox.appendChild(f);
      }
      yBox.classList.add('is-loading');
      yBox.dataset.org = org;
      f.src = `https://yandex.ru/maps-reviews-widget/${org}?comments`;
    };
    // грузим, только когда блок близко к экрану
    new IntersectionObserver(([en], obs) => {
      if (!en.isIntersecting) return;
      setOrg(yBox.dataset.org);
      obs.disconnect();
    }, { rootMargin: '400px 0px' }).observe(yBox);
    $$('.ywidget__tab').forEach((tab) => tab.addEventListener('click', () => {
      $$('.ywidget__tab').forEach((x) => { x.classList.toggle('is-active', x === tab); x.setAttribute('aria-selected', x === tab); });
      $('.js-yall').href = tab.dataset.url;
      setOrg(tab.dataset.org);
    }));
  }

  /* разметку не трогаем, если список не изменился: иначе фото мигали бы при каждой правке */
  function renderResults() {
    const html = LH.results.map((r, i) => `
      <figure class="result" role="listitem">
        <button type="button" class="result__open" data-index="${i}" aria-label="${esc(r[lang])}">
          <img src="${esc(r.src)}" width="540" height="960" loading="lazy" decoding="async" alt="${lang === 'uz' ? 'Lazer epilyatsiyasidan oldin va keyin' : 'До и после лазерной эпиляции'} — ${esc(r[lang])}">
        </button>
        <figcaption>${esc(r[lang])}</figcaption>
      </figure>`).join('');
    if (renderResults.last !== html) resTrack.innerHTML = renderResults.last = html;
  }

  /* ---------- акция над первым экраном ---------- */
  function renderPromo() {
    const el = $('.js-promo');
    const p = LH.promo;
    el.hidden = !LHContent.promoActive(p);
    if (el.hidden) return;
    $('span', el).innerHTML = LHContent.toHtml((lang === 'uz' && p.uz) || p.ru);
    if (p.url) { el.href = p.url; el.target = p.url[0] === '#' ? '' : '_blank'; el.rel = 'noopener'; } else el.removeAttribute('href');
  }

  /* ---------- правки из панели /ai: применяются без перезагрузки страницы ---------- */
  const hideStyle = document.head.appendChild(document.createElement('style'));
  function applySite(values) {
    LHContent.apply(LH, base, values);
    ruDict = { ...ruBase, ...LH.ru };
    document.title = LHContent.toPlain(ruDict.seo_title);
    $('meta[name="description"]').content = LHContent.toPlain(ruDict.seo_desc);

    $$('.js-tg').forEach((a) => { a.href = LH.links.telegram; });
    $$('.js-ig').forEach((a) => { a.href = LH.links.instagram; });
    const phones = { 1: LH.links.phoneLabel, 2: LH.links.phone2Label };
    $$('[data-phone]').forEach((a) => {
      a.href = LHContent.telHref(phones[a.dataset.phone]);
      const text = $('[data-phone-label]', a);
      if (text) text.textContent = phones[a.dataset.phone];
    });
    // адрес филиала поменяли — маршрут строится до нового
    $$('[data-map]').forEach((a) => {
      const n = a.dataset.map;
      a.dataset.href = a.dataset.href || a.href;
      a.href = LH.ru[`br${n}_addr`] ? LHContent.mapUrl(LHContent.CITY[n], LHContent.toPlain(ruDict[`br${n}_addr`])) : a.dataset.href;
    });
    hideStyle.textContent = LH.hiddenSections.map((id) => `[data-sec="${id}"],a[href="#${id}"]{display:none!important}`).join('');
    applyLang();
  }

  /* ---------- старт ---------- */
  let rev = -1;
  // { rev, values }. fresh — ответ /site.json; /site-data.js может прийти из кэша и быть старее того, что уже показано
  function onSite(site, fresh) {
    if (!site || site.rev === rev || (!fresh && site.rev < rev)) return;
    rev = site.rev;
    store.set('lh-site', JSON.stringify(site));
    applySite(site.values);
  }

  if (editing) {
    applySite({});
    window.LHSite = {
      preview: applySite,
      lang: (l) => { lang = l; applyLang(); },
      // тексты страницы по порядку и по разделам: из них панель строит список для правки
      catalog: () => {
        const out = [];
        const seen = new Set();
        const add = (key, sec) => { if (!seen.has(key)) { seen.add(key); out.push({ key, sec, ru: LHContent.toPlain(ruBase[key]), uz: base.uz[key] == null ? null : LHContent.toPlain(base.uz[key]) }); } };
        $$('[data-i18n]').forEach((el) => {
          const box = el.closest('[data-sec], .hero, .header, .mobile-menu, .footer, .mbar');
          add(el.dataset.i18n, !box ? 'other' : box.dataset.sec || box.classList[0]);
        });
        Object.keys(LH.ruExtra).forEach((k) => add(k, k.startsWith('quiz') ? 'quiz' : 'prices'));
        ['seo_title', 'seo_desc'].forEach((k) => add(k, 'seo'));
        return out;
      },
      focus: (key) => {
        $$('.lh-picked').forEach((el) => el.classList.remove('lh-picked'));
        const el = $$(`[data-i18n="${key}"]`).find((x) => x.offsetParent);
        if (!el) return;
        el.classList.add('lh-picked');
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    };
    document.documentElement.classList.add('is-editing');
    // клик по тексту открывает его в панели, а не срабатывает как ссылка
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-i18n]');
      const list = e.target.closest('.js-faq, .js-prep-panel, .js-contra, .js-zones, .js-results, [data-phone], .js-promo');
      const pick = el ? { key: el.dataset.i18n } : list ? { area: (list.className.match(/js-(faq|prep|contra|zones|results|promo)/) || [0, 'phone'])[1] } : null;
      if (!pick && !e.target.closest('a')) return;
      if (e.target.closest('.contra > summary')) { const d = e.target.closest('.contra'); d.open = !d.open; }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (pick) window.parent.postMessage({ type: 'lh-pick', ...pick }, location.origin);
    }, true);
    window.parent.postMessage({ type: 'lh-ready' }, location.origin);
  } else {
    // прошлые правки из памяти браузера — чтобы текст не мигал, пока грузятся свежие
    let saved = null;
    try { saved = JSON.parse(store.get('lh-site')); } catch (e) { /* нет или битые */ }
    applySite({});
    if (saved) onSite(saved);
    if (window.LH_SITE) onSite(window.LH_SITE);
    else window.lhOnSite = (site) => onSite(site); // файл ещё грузится и вызовет lhOnSite сам

    // открытая страница сама подхватывает правки: сразу после загрузки, первые 5 минут раз в 10 секунд,
    // потом раз в минуту. Скрытая вкладка не спрашивает: каждый запрос считается в лимит Vercel
    const check = () => {
      if (document.hidden) return;
      fetch('/site.json').then((r) => (r.ok ? r.json() : null)).then((site) => onSite(site, true)).catch(() => { /* нет сети — покажем, что есть */ });
    };
    const opened = Date.now();
    const loop = () => { check(); setTimeout(loop, Date.now() - opened < 300000 ? 10000 : 60000); };
    loop();
    document.addEventListener('visibilitychange', check);
  }
})();

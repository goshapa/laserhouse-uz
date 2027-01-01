/* Laser House — вкладки панели про сайт: страница, цены, вопросы, фото, контакты и акция, версии.
   Черновик D — это values целиком (см. content.js). Предпросмотр — настоящий сайт в iframe: /?edit=1 */
window.LHSitePanel = (P) => {
  'use strict';

  const { $, $$, esc, api, act, ask, toast, head, fmtDate } = P;
  const C = window.LHContent;
  const base = C.snapshot(LH);
  const zone = (k) => (k === 'bikini' ? 'Бикини (любое)' : LH.zones[k].ru);
  const fmt = (n) => Number(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ');
  const digits = (s) => Number(String(s).replace(/\D/g, '')) || 0;

  const TABS = [['site', 'Страница'], ['prices', 'Цены'], ['lists', 'Вопросы и памятка'], ['photos', 'Фото'], ['contacts', 'Акция и контакты'], ['sitelog', 'Версии']];
  const PART = { text: 'Тексты', price: 'Цены', complexes: 'Комплексы DEKA', faq: 'Вопросы', prep: 'Подготовка', contra: 'Противопоказания', results: 'Фото «до и после»', contacts: 'Контакты', hidden: 'Разделы', promo: 'Акция', photos: 'Фото прайсов' };
  const SEC = {
    header: 'Шапка и меню', hero: 'Первый экран', trust: 'Полоса с аппаратами', bye: 'Прощайте, мучения', lasers: 'Лазеры', quiz: 'Тест «Какой лазер»',
    prices: 'Цены и калькулятор', course: 'Как это работает', results: 'Результаты', pain: 'Это больно?', shy: 'Стесняетесь бикини?', prep: 'Памятка', contra: 'Противопоказания',
    reviews: 'Отзывы', faq: 'Вопросы', cert: 'Сертификат', branches: 'Филиалы', final: 'Последний экран', footer: 'Низ сайта', mbar: 'Кнопка внизу на телефоне', 'mobile-menu': 'Меню на телефоне', seo: 'Для Google и Яндекса', other: 'Остальное'
  };
  const CAN_HIDE = ['trust', 'bye', 'lasers', 'quiz', 'prices', 'course', 'results', 'pain', 'shy', 'prep', 'contra', 'reviews', 'faq', 'cert', 'branches', 'final'];
  const PHOTO_NAME = { 'women-ru': 'Женский прайс, русский', 'women-uz': 'Женский прайс, узбекский', 'men-ru': 'Мужской прайс, русский', 'men-uz': 'Мужской прайс, узбекский', 'deka-complex-ru': 'Комплексы DEKA, русский', 'deka-complex-uz': 'Комплексы DEKA, узбекский', phototypes: 'Фототипы кожи' };

  let D = {};
  const ui = { key: null, open: null, q: '', lang: 'ru', wide: false, list: 'women.alex', part: 'faq' };
  let catalog = [];
  let frame = null;

  const saved = () => P.state().site.values;
  const canon = (v) => JSON.stringify(Object.keys(PART).map((k) => (v[k] === undefined ? null : v[k])));
  const changedParts = () => Object.keys(PART).filter((k) => JSON.stringify(D[k]) !== JSON.stringify(saved()[k]));
  const dirty = () => canon(D) !== canon(saved());
  const reset = () => { D = C.clone(saved()); };

  /* правка списка: пока он не менялся, в черновике его нет — берём исходный */
  const listOf = (k) => D[k] || (D[k] = C.clone(base[k]));
  const view = (k) => D[k] || base[k];
  const touch = () => { P.refresh(); if (frame && frame.contentWindow && frame.contentWindow.LHSite) frame.contentWindow.LHSite.preview(C.clone(D)); };

  /* ---------- страница: сайт слева, тексты справа ---------- */
  const entry = (key) => catalog.find((x) => x.key === key);
  const textOf = (key, lang) => { const o = (D.text || {})[lang]; return o && key in o ? o[key] : entry(key)[lang]; };
  function setText(key, lang, value) {
    const t = D.text = { ...(D.text || {}) };
    t[lang] = { ...(t[lang] || {}) };
    if (value === (entry(key)[lang] || '')) delete t[lang][key]; else t[lang][key] = value;
    if (!Object.keys(t[lang]).length) delete t[lang];
    if (!Object.keys(t).length) delete D.text;
    touch();
  }

  function viewSite(v) {
    v.innerHTML = `${head('Сайт', 'Нажмите и <em>поправьте</em>', 'Нажмите на любой текст на странице и измените его рядом. Посетители увидят правки, когда вы нажмёте «Опубликовать».')}
      <div class="s-bar">
        <div class="p-seg" role="group" aria-label="Язык предпросмотра">${[['ru', 'Русский'], ['uz', 'O‘zbekcha']].map(([id, n]) => `<button data-lang="${id}" class="${ui.lang === id ? 'is-active' : ''}">${n}</button>`).join('')}</div>
        <div class="p-seg s-width" role="group" aria-label="Ширина предпросмотра">${[[false, 'Телефон'], [true, 'Компьютер']].map(([w, n]) => `<button data-wide="${w}" class="${ui.wide === w ? 'is-active' : ''}">${n}</button>`).join('')}</div>
      </div>
      <div class="s-site ${ui.wide ? 'is-wide' : ''}">
        <div class="s-frame"><iframe src="/?edit=1" title="Предпросмотр сайта"></iframe></div>
        <div class="s-side" data-side><p class="muted">Загружаю страницу…</p></div>
      </div>`;
    frame = $('iframe', v);
    $$('[data-lang]', v).forEach((b) => { b.onclick = () => { ui.lang = b.dataset.lang; $$('[data-lang]', v).forEach((x) => x.classList.toggle('is-active', x === b)); if (frame.contentWindow.LHSite) frame.contentWindow.LHSite.lang(ui.lang); }; });
    $$('[data-wide]', v).forEach((b) => { b.onclick = () => { ui.wide = b.dataset.wide === 'true'; $$('[data-wide]', v).forEach((x) => x.classList.toggle('is-active', x === b)); $('.s-site', v).classList.toggle('is-wide', ui.wide); }; });
  }

  function renderSide() {
    const s = $('[data-side]');
    if (!s || !catalog.length) return;
    const e = ui.key && entry(ui.key);
    if (e) {
      const noUz = e.key.startsWith('seo_');
      s.innerHTML = `<button class="p-link" data-back>← Все тексты</button>
        <h2 class="h3">${esc(SEC[e.sec] || SEC.other)}</h2>
        <label class="p-label" for="t-ru">Русский</label><textarea class="p-area" id="t-ru" rows="5">${esc(textOf(e.key, 'ru'))}</textarea>
        ${noUz ? '' : `<label class="p-label" for="t-uz">Узбекский</label><textarea class="p-area" id="t-uz" rows="5" placeholder="Пусто — как на русском">${esc(textOf(e.key, 'uz') || '')}</textarea>`}
        <p class="s-hint">${noUz ? 'Этот текст виден в результатах поиска и на вкладке браузера.' : 'Слово в *звёздочках* выделяется золотым. Enter — новая строка.'}</p>
        <button class="p-link" data-orig>Вернуть исходный текст</button>`;
      $('[data-back]', s).onclick = () => { ui.key = null; renderSide(); };
      $('#t-ru').oninput = (x) => setText(e.key, 'ru', x.target.value);
      if (!noUz) $('#t-uz').oninput = (x) => setText(e.key, 'uz', x.target.value);
      $('[data-orig]', s).onclick = () => { setText(e.key, 'ru', e.ru); setText(e.key, 'uz', e.uz || ''); renderSide(); };
      return;
    }
    const q = ui.q.trim().toLowerCase();
    const secs = [...new Set(catalog.map((x) => x.sec))];
    s.innerHTML = `<input class="p-input" type="search" placeholder="Найти текст" aria-label="Найти текст" value="${esc(ui.q)}" data-q>
      ${secs.map((id) => {
        const list = catalog.filter((x) => x.sec === id && (!q || `${textOf(x.key, 'ru')} ${textOf(x.key, 'uz') || ''}`.toLowerCase().includes(q)));
        if (!list.length) return '';
        const hidden = (D.hidden || []).includes(id);
        return `<details class="s-sec" data-sec-id="${id}" ${q || ui.open === id ? 'open' : ''}><summary><span>${SEC[id] || id}${hidden ? ' <small>скрыт</small>' : ''}</span>
          ${CAN_HIDE.includes(id) ? `<button class="p-switch" role="switch" aria-checked="${!hidden}" aria-label="Показывать раздел «${SEC[id]}»" data-hide="${id}"></button>` : ''}</summary>
          ${list.map((x) => `<button class="s-text" data-key="${x.key}">${esc((textOf(x.key, 'ru') || '(пусто)').replace(/\*/g, ''))}</button>`).join('')}</details>`;
      }).join('') || '<p class="muted">Ничего не найдено</p>'}`;
    const input = $('[data-q]', s);
    input.oninput = () => { ui.q = input.value; renderSide(); const n = $('[data-q]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
    $$('[data-key]', s).forEach((b) => { b.onclick = () => pick(b.dataset.key, true); });
    $$('.s-sec', s).forEach((d) => { d.ontoggle = () => { if (d.open) ui.open = d.dataset.secId; else if (ui.open === d.dataset.secId) ui.open = null; }; });
    $$('[data-hide]', s).forEach((b) => {
      b.onclick = (ev) => {
        ev.preventDefault(); // не раскрывать раздел
        const id = b.dataset.hide;
        const now = D.hidden || [];
        const next = CAN_HIDE.filter((x) => (x === id ? !now.includes(x) : now.includes(x)));
        if (next.length) D.hidden = next; else delete D.hidden;
        touch(); renderSide();
      };
    });
  }
  function pick(key, fromList) {
    if (!entry(key)) return;
    ui.key = key;
    renderSide();
    if (fromList) frame.contentWindow.LHSite.focus(key);
    else if (window.innerWidth <= 1080) $('[data-side]').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !frame || e.source !== frame.contentWindow || !e.data) return;
    if (e.data.type === 'lh-ready') {
      const w = frame.contentWindow.LHSite;
      catalog = w.catalog();
      w.preview(C.clone(D));
      w.lang(ui.lang);
      renderSide();
    }
    if (e.data.type === 'lh-pick') {
      if (e.data.key) return pick(e.data.key);
      const to = { faq: ['lists', 'faq'], prep: ['lists', 'prep'], contra: ['lists', 'contra'], zones: ['prices'], results: ['photos'], promo: ['contacts'], phone: ['contacts'] }[e.data.area];
      if (!to) return;
      if (to[1]) ui.part = to[1];
      P.go(to[0]);
    }
  });

  /* ---------- цены ---------- */
  const LIST_NAME = { 'women.alex': 'Женщины: Candela и DEKA', 'women.diode': 'Женщины: HairBoss', 'men.alex': 'Мужчины: Candela', 'men.diode': 'Мужчины: HairBoss' };
  const rowsOf = (id) => { const [sex, dev] = id.split('.'); return base.prices[sex][dev]; };
  const rowValue = (values, id, row) => ((values.price || {})[id] || {})[row[0]] || [row[1], row[2], row[3] || null, 0];
  function setRow(id, row, patch) {
    const next = [...rowValue(D, id, row)];
    Object.entries(patch).forEach(([i, x]) => { next[i] = x; });
    const price = C.clone(D.price || {});
    price[id] = { ...(price[id] || {}), [row[0]]: next };
    if (JSON.stringify(next) === JSON.stringify([row[1], row[2], row[3] || null, 0])) delete price[id][row[0]];
    if (!Object.keys(price[id]).length) delete price[id];
    if (Object.keys(price).length) D.price = price; else delete D.price;
    touch();
  }
  const sumsOf = (values) => values.complexes || base.complexes.map((c) => c[1]);

  function viewPrices(v) {
    const id = ui.list;
    v.innerHTML = `${head('Сайт', 'Цены <em>на всё</em>', 'Одна цена сразу меняется на сайте, в боте и в расчётах ИИ в Telegram и Instagram.')}
      <div class="p-note">Фото прайсов и первые сообщения ИИ — это отдельные картинки и тексты. После смены цен обновите и их: «Фото» и «Поведение».</div>
      <select class="p-select s-pick" aria-label="Прайс" data-list>${C.PRICE_LISTS.map((x) => `<option value="${x}" ${x === id ? 'selected' : ''}>${LIST_NAME[x]}</option>`).join('')}</select>
      <div class="s-prices">
        <div class="s-row s-row--head"><span>Зона</span><span>Цена, сум</span><span>Без скидки</span><span>Минут</span><span>На сайте</span></div>
        ${rowsOf(id).map((row, i) => {
          const [mins, price, old, off] = rowValue(D, id, row);
          const n = esc(zone(row[0]));
          return `<div class="s-row ${off ? 'is-off' : ''}" data-row="${i}"><b>${n}</b>
            <label><span>Цена</span><input class="p-input" inputmode="numeric" value="${fmt(price)}" data-f="1" aria-label="${n}: цена"></label>
            <label><span>Без скидки</span><input class="p-input" inputmode="numeric" value="${old ? fmt(old) : ''}" placeholder="нет" data-f="2" aria-label="${n}: цена без скидки"></label>
            <label><span>Минут</span><input class="p-input" inputmode="numeric" value="${mins || ''}" placeholder="нет" data-f="0" aria-label="${n}: минут"></label>
            <button class="p-switch" role="switch" aria-checked="${!off}" aria-label="Показывать «${n}»" data-off></button></div>`;
        }).join('')}
      </div>
      <h2 class="h3 s-h">Комплексы DEKA</h2>
      <p class="p-editor__lead">По этим ценам ИИ считает клиентам из рекламы DEKA, если зоны совпали полностью.</p>
      <div class="s-prices">${base.complexes.map(([zones], i) => `<div class="s-row s-row--two"><b>${esc(zones.map(zone).join(' + '))}</b><label><span>Цена</span><input class="p-input" inputmode="numeric" value="${fmt(sumsOf(D)[i])}" data-complex="${i}" aria-label="Цена комплекса"></label></div>`).join('')}</div>`;
    $('[data-list]', v).onchange = (e) => { ui.list = e.target.value; viewPrices(v); };
    $$('[data-row]', v).forEach((el) => {
      const row = rowsOf(id)[el.dataset.row];
      $$('[data-f]', el).forEach((inp) => {
        const f = Number(inp.dataset.f);
        inp.oninput = () => setRow(id, row, { [f]: digits(inp.value) || (f === 2 ? null : 0) });
        inp.onblur = () => { const x = rowValue(D, id, row)[f]; inp.value = x ? (f ? fmt(x) : x) : ''; };
      });
      $('[data-off]', el).onclick = () => { setRow(id, row, { 3: rowValue(D, id, row)[3] ? 0 : 1 }); const y = window.scrollY; viewPrices(v); window.scrollTo(0, y); };
    });
    $$('[data-complex]', v).forEach((inp) => {
      inp.oninput = () => {
        const next = [...sumsOf(D)];
        next[inp.dataset.complex] = digits(inp.value);
        if (JSON.stringify(next) === JSON.stringify(base.complexes.map((c) => c[1]))) delete D.complexes; else D.complexes = next;
        touch();
      };
      inp.onblur = () => { const x = sumsOf(D)[inp.dataset.complex]; inp.value = x ? fmt(x) : ''; };
    });
  }

  /* какие старые цены остались в текстах ИИ после публикации */
  function stalePrices(before, after) {
    const sums = new Set();
    C.PRICE_LISTS.forEach((id) => rowsOf(id).forEach((row) => { const a = rowValue(before, id, row)[1]; if (a !== rowValue(after, id, row)[1]) sums.add(fmt(a)); }));
    if (!sums.size && JSON.stringify(sumsOf(before)) === JSON.stringify(sumsOf(after))) return null;
    const found = Object.entries(P.state().prompts).map(([k, t]) => [P.keyName(k), [...sums].filter((x) => new RegExp(`(^|[^\\d ]|[^\\d] )${x}(?! ?\\d)`).test(t.replace(/\u00a0/g, ' ')))]).filter(([, l]) => l.length);
    return found.map(([name, l]) => `«${name}»: ${l.join(', ')}`);
  }

  /* ---------- вопросы, памятка, противопоказания ---------- */
  const move = (list, i, d) => { const [x] = list.splice(i, 1); list.splice(i + d, 0, x); };
  const tools = (i, n) => `<div class="p-rule__tools"><button class="p-link" data-up="${i}" ${i ? '' : 'disabled'}>Выше</button><button class="p-link" data-down="${i}" ${i < n - 1 ? '' : 'disabled'}>Ниже</button><button class="p-link p-link--danger" data-rm="${i}" ${n > 1 ? '' : 'disabled'}>Удалить</button></div>`;
  const field = (label, path, value, rows) => `<label class="s-field"><span class="p-label">${label}</span><textarea class="p-area" rows="${rows}" data-path="${path}">${esc(value)}</textarea></label>`;
  function bindTools(v, key, redraw, what) {
    $$('[data-up]', v).forEach((b) => { b.onclick = () => { move(listOf(key), Number(b.dataset.up), -1); touch(); redraw(); }; });
    $$('[data-down]', v).forEach((b) => { b.onclick = () => { move(listOf(key), Number(b.dataset.down), 1); touch(); redraw(); }; });
    $$('[data-rm]', v).forEach((b) => { b.onclick = async () => { if (!(await ask({ title: 'Удалить?', text: `${what} пропадёт с сайта после публикации.`, ok: 'Удалить', danger: true }))) return; listOf(key).splice(Number(b.dataset.rm), 1); touch(); redraw(); }; });
  }

  function viewLists(v) {
    const part = ui.part;
    const redraw = () => viewLists(v);
    const list = view(part);
    const body = part === 'faq' ? `${list.map((f, i) => `<div class="s-card" data-i="${i}">
          <div class="s-two">${field('Вопрос', 'q.ru', f.q.ru, 2)}${field('Вопрос на узбекском', 'q.uz', f.q.uz, 2)}${field('Ответ', 'a.ru', f.a.ru, 6)}${field('Ответ на узбекском', 'a.uz', f.a.uz, 6)}</div>${tools(i, list.length)}</div>`).join('')}
        <button class="btn btn--ghost btn--sm" data-new>Добавить вопрос</button>`
      : part === 'prep' ? `<p class="p-editor__lead">Каждый пункт — с новой строки.</p>${list.map((p, i) => `<div class="s-card" data-i="${i}">
          <div class="s-two">${field('Когда', 'ru', p.ru, 1)}${field('Когда, на узбекском', 'uz', p.uz, 1)}${field('Что делать', 'items.ru', p.items.ru.join('\n'), 6)}${field('Что делать, на узбекском', 'items.uz', p.items.uz.join('\n'), 6)}</div>${tools(i, list.length)}</div>`).join('')}
        <button class="btn btn--ghost btn--sm" data-new ${list.length >= 8 ? 'disabled' : ''}>Добавить этап</button>`
      : `<p class="p-editor__lead">Каждый пункт — с новой строки.</p><div class="s-card"><div class="s-two">${field('Русский', 'ru', list.ru.join('\n'), 16)}${field('Узбекский', 'uz', list.uz.join('\n'), 16)}</div></div>`;
    v.innerHTML = `${head('Сайт', 'Вопросы и <em>памятка</em>', 'Эти списки видны на сайте и в меню бота. ИИ отвечает по своему скрипту: если меняется правило или факт, поправьте и «Скрипт».')}
      <div class="p-seg" role="group">${[['faq', 'Вопросы'], ['prep', 'Подготовка'], ['contra', 'Противопоказания']].map(([id, n]) => `<button data-part="${id}" class="${part === id ? 'is-active' : ''}">${n}</button>`).join('')}</div>${body}
      <p class="s-h"><button class="p-link" data-orig ${D[part] ? '' : 'disabled'}>Вернуть исходный список</button></p>`;
    $$('[data-part]', v).forEach((b) => { b.onclick = () => { ui.part = b.dataset.part; redraw(); }; });
    $$('[data-path]', v).forEach((t) => {
      t.oninput = () => {
        const card = t.closest('[data-i]');
        let o = card ? listOf(part)[card.dataset.i] : listOf(part);
        const path = t.dataset.path.split('.');
        const last = path.pop();
        path.forEach((k) => { o = o[k]; });
        o[last] = part === 'contra' || path[0] === 'items' ? t.value.split('\n').map((x) => x.trim()).filter(Boolean) : t.value;
        $('[data-orig]', v).disabled = false;
        touch();
      };
    });
    if (part !== 'contra') bindTools(v, part, redraw, part === 'faq' ? 'Вопрос' : 'Этап');
    const add = $('[data-new]', v);
    if (add) add.onclick = () => {
      listOf(part).push(part === 'faq' ? { q: { ru: 'Новый вопрос', uz: '' }, a: { ru: 'Ответ', uz: '' } } : { ru: 'Новый этап', uz: '', items: { ru: ['Новый пункт'], uz: [] } });
      touch(); redraw();
      $$('.s-card', v).pop().scrollIntoView({ block: 'center' });
    };
    $('[data-orig]', v).onclick = () => { delete D[part]; touch(); redraw(); };
  }

  /* ---------- фото: сжимаем в браузере, на сервер уходит JPEG до 650 КБ ---------- */
  async function toJpeg(file, maxW, maxH, crop) {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
    if (!img) throw new Error('Не получилось открыть фото. Подойдут JPG, PNG и WebP.');
    const c = document.createElement('canvas');
    const k = crop ? Math.max(maxW / img.width, maxH / img.height) : Math.min(1, maxW / img.width, maxH / img.height);
    c.width = crop ? maxW : Math.round(img.width * k);
    c.height = crop ? maxH : Math.round(img.height * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k);
    for (let q = 0.88; q > 0.3; q -= 0.1) {
      const url = c.toDataURL('image/jpeg', q);
      if (url.length < 650 * 1024 * 4 / 3) return url;
    }
    throw new Error('Фото слишком большое.');
  }
  const upload = async (image) => (await api('site.upload', { image })).url;
  function choose(onFile) {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = async () => {
      if (!inp.files[0]) return;
      toast('Загружаю фото…');
      if (await act(async () => { await onFile(inp.files[0]); return true; }, 'Фото загружено. Осталось опубликовать.')) touch();
    };
    inp.click();
  }

  function viewPhotos(v) {
    const list = view('results');
    const redraw = () => { if (P.tab() === 'photos') viewPhotos($('#view')); };
    const pair = async (file) => ({ src: await upload(await toJpeg(file, 540, 960, true)), full: await upload(await toJpeg(file, 1080, 1920)) });
    v.innerHTML = `${head('Сайт', 'Фото и <em>прайсы</em>', 'Фото сжимаются сами, загружать можно прямо с телефона.')}
      <h2 class="h3 s-h">До и после</h2><p class="p-editor__lead">Вертикальные фото 9:16. Публикуйте только те, на которые клиент дал согласие.</p>
      <div class="s-photos">${list.map((r, i) => `<div class="s-photo"><img src="${esc(r.src)}" alt="${esc(r.ru)}" loading="lazy">
        <input class="p-input" value="${esc(r.ru)}" maxlength="80" placeholder="Подпись" aria-label="Подпись" data-cap="${i}" data-l="ru">
        <input class="p-input" value="${esc(r.uz)}" maxlength="80" placeholder="Подпись на узбекском" aria-label="Подпись на узбекском" data-cap="${i}" data-l="uz">
        <div class="p-rule__tools"><button class="p-link" data-swap="${i}">Заменить</button></div>${tools(i, list.length)}</div>`).join('')}</div>
      <button class="btn btn--ghost btn--sm" data-new>Добавить фото</button>
      <h2 class="h3 s-h">Фото, которые отправляет ИИ</h2><p class="p-editor__lead">Их получают клиенты в Telegram и Instagram. На самом сайте этих фото нет.</p>
      <div class="s-photos">${Object.keys(PHOTO_NAME).map((k) => `<div class="s-photo"><a href="${esc(photo(k))}" target="_blank" rel="noopener"><img src="${esc(photo(k))}" alt="${PHOTO_NAME[k]}" loading="lazy"></a><b>${PHOTO_NAME[k]}</b>
        <div class="p-rule__tools"><button class="p-link" data-photo="${k}">Заменить</button><button class="p-link" data-photo-orig="${k}" ${(D.photos || {})[k] ? '' : 'disabled'}>Вернуть исходное</button></div></div>`).join('')}</div>`;
    $$('[data-cap]', v).forEach((inp) => { inp.oninput = () => { listOf('results')[inp.dataset.cap][inp.dataset.l] = inp.value; touch(); }; });
    $$('[data-swap]', v).forEach((b) => { b.onclick = () => choose(async (f) => { const p = await pair(f); Object.assign(listOf('results')[b.dataset.swap], p); redraw(); }); });
    $('[data-new]', v).onclick = () => choose(async (f) => { const p = await pair(f); listOf('results').push({ ...p, ru: 'Новое фото', uz: 'Yangi surat' }); redraw(); });
    bindTools(v, 'results', redraw, 'Фото');
    $$('[data-photo]', v).forEach((b) => { b.onclick = () => choose(async (f) => { const url = await upload(await toJpeg(f, 1125, 2000)); D.photos = { ...(D.photos || {}), [b.dataset.photo]: url }; redraw(); }); });
    $$('[data-photo-orig]', v).forEach((b) => { b.onclick = () => { D.photos = { ...D.photos }; delete D.photos[b.dataset.photoOrig]; if (!Object.keys(D.photos).length) delete D.photos; touch(); redraw(); }; });
  }
  const photo = (key) => (D.photos || {})[key] || `/assets/img/prices/${key}.jpg`;

  /* ---------- акция и контакты ---------- */
  function viewContacts(v) {
    const p = D.promo || {};
    const c = D.contacts || {};
    const was = { phone: base.links.phoneLabel, phone2: base.links.phone2Label, telegram: base.links.telegram, instagram: base.links.instagram };
    const line = (k, name, type) => `<label class="s-field"><span class="p-label">${name}</span><input class="p-input" type="${type}" value="${esc(c[k] === undefined ? was[k] : c[k])}" data-c="${k}"></label>`;
    v.innerHTML = `${head('Сайт', 'Акция и <em>контакты</em>', 'Акция — золотая полоса над первым экраном сайта. Телефоны и ссылки меняются сразу во всех местах сайта и в боте.')}
      <div class="s-card"><div class="p-channel__top"><h2 class="h3">Акция на сайте</h2><button class="p-switch" role="switch" aria-checked="${!!p.on}" aria-label="Показывать акцию" data-on></button></div>
        <div class="s-two">
          <label class="s-field"><span class="p-label">Текст</span><textarea class="p-area" rows="2" maxlength="300" data-p="ru" placeholder="Например: до 31 января подмышки в подарок к ногам">${esc(p.ru || '')}</textarea></label>
          <label class="s-field"><span class="p-label">Текст на узбекском</span><textarea class="p-area" rows="2" maxlength="300" data-p="uz">${esc(p.uz || '')}</textarea></label>
          <label class="s-field"><span class="p-label">Последний день (необязательно)</span><input class="p-input" type="date" data-p="until" value="${esc(p.until || '')}"></label>
          <label class="s-field"><span class="p-label">Ссылка при нажатии (необязательно)</span><input class="p-input" type="text" data-p="url" placeholder="https://t.me/LaserHouseuzbot?start=book" value="${esc(p.url || '')}"></label>
        </div>
        <div class="p-channel__top"><span>ИИ рассказывает об акции, если клиент спросит о скидках</span><button class="p-switch" role="switch" aria-checked="${!!p.ai}" aria-label="ИИ знает об акции" data-ai></button></div></div>
      <div class="s-card"><h2 class="h3">Контакты</h2><div class="s-two">${line('phone', 'Телефон, Ташкент', 'tel')}${line('phone2', 'Телефон, Самарканд', 'tel')}${line('telegram', 'Telegram', 'url')}${line('instagram', 'Instagram', 'url')}</div>
        <p class="s-hint">Адреса и ориентиры филиалов меняются на вкладке «Страница», раздел «Филиалы». В скрипте ИИ адреса и телефон записаны отдельно: поправьте и там.</p></div>`;
    const setPromo = (patch) => { const next = { on: false, ru: '', uz: '', url: '', until: '', ai: false, ...D.promo, ...patch }; if (next.on || next.ru || next.uz) D.promo = next; else delete D.promo; touch(); };
    $('[data-on]', v).onclick = () => { setPromo({ on: !(D.promo || {}).on, ru: $('[data-p="ru"]', v).value || '' }); $('[data-on]', v).setAttribute('aria-checked', !!(D.promo || {}).on); };
    $('[data-ai]', v).onclick = () => { setPromo({ ai: !(D.promo || {}).ai }); $('[data-ai]', v).setAttribute('aria-checked', !!(D.promo || {}).ai); };
    $$('[data-p]', v).forEach((i) => { i.oninput = () => setPromo({ [i.dataset.p]: i.value }); });
    $$('[data-c]', v).forEach((i) => {
      i.oninput = () => {
        const next = { ...(D.contacts || {}), [i.dataset.c]: i.value };
        if (!i.value.trim() || i.value.trim() === was[i.dataset.c]) delete next[i.dataset.c];
        if (Object.keys(next).length) D.contacts = next; else delete D.contacts;
        touch();
      };
    });
  }

  /* ---------- версии ---------- */
  function viewLog(v) {
    const s = P.state().site;
    v.innerHTML = `${head('Сайт', 'Версии <em>сайта</em>', 'Каждая публикация становится версией, к любой можно вернуться одним нажатием. Хранятся последние 30.')}
      ${s.log.map((e) => `<div class="p-ver"><div class="p-ver__n">№${e.rev}</div><div>${esc(e.changed.map((k) => PART[k] || k).join(', '))}${e.note ? ` — ${esc(e.note)}` : ''}<small>${esc(e.by)}, ${fmtDate(e.at)}</small></div>
        ${e.rev === s.rev ? '<span class="p-tag">Сейчас</span>' : `<button class="p-link" data-restore="${e.rev}">Вернуть</button>`}</div>`).join('')}
      <div class="p-ver"><div class="p-ver__n">№0</div><div>Исходный сайт<small>Без правок из панели</small></div>${s.rev === 0 ? '<span class="p-tag">Сейчас</span>' : '<button class="p-link" data-restore="0">Вернуть</button>'}</div>`;
    $$('[data-restore]', v).forEach((b) => {
      b.onclick = async () => {
        const rev = Number(b.dataset.restore);
        if (!(await ask({ title: `Вернуть версию №${rev}?`, text: `Сайт сразу станет таким, как в этой версии. Текущая останется в истории.${dirty() ? ' Неопубликованные правки сайта пропадут.' : ''}`, ok: 'Вернуть' }))) return;
        const r = await act(() => api('site.restore', { rev, baseRev: P.state().site.rev }), `Версия №${rev} снова на сайте`);
        if (r) { P.state().site = r.site; reset(); P.render(); }
      };
    });
  }

  async function save(note) {
    const before = saved();
    const r = await act(() => api('site.save', { values: D, baseRev: P.state().site.rev, note }), 'Опубликовано. Сайт уже обновился.');
    if (!r) return false;
    P.state().site = r.site;
    reset();
    const stale = stalePrices(before, r.site.values);
    return stale ? { stale } : true;
  }
  const warnStale = (list) => ask({
    title: 'Цены обновлены. Проверьте ещё два места',
    text: `1. Фото прайсов: на картинках остались старые цены, загрузите новые на вкладке «Фото». 2. Тексты ИИ: ${list.length ? `старые цены остались здесь — ${list.join('; ')}.` : 'старых цен отдельных зон не нашлось, но в первых сообщениях есть суммы за несколько зон, посмотрите их на вкладке «Поведение».'}`,
    ok: 'Понятно'
  });

  return {
    TABS, reset, dirty, save, warnStale, photo,
    names: () => changedParts().map((k) => PART[k]),
    VIEWS: { site: viewSite, prices: viewPrices, lists: viewLists, photos: viewPhotos, contacts: viewContacts, sitelog: viewLog }
  };
};

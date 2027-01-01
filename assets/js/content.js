/* Laser House — правки сайта из панели /ai поверх исходных данных (data.js и index.html).
   Один и тот же код работает на сайте, в панели и на сервере (бот и ИИ), поэтому цены и адреса везде одинаковые.

   values — только отличия от исходного:
     text      { ru: { ключ: текст }, uz: { … } }          тексты по data-i18n; *слово* — золотой курсив, перенос строки — новая строка
     price     { 'women.alex': { зона: [минуты, цена, цена без скидки | null, скрыта 0/1] } }
     complexes [цена, …]                                    комплексы DEKA по порядку LH.complexes
     faq, prep, contra, results                             списки целиком
     contacts  { phone, phone2, telegram, instagram }
     hidden    [раздел, …]                                  скрытые разделы сайта (data-sec)
     promo     { on, ru, uz, url, until, ai }               полоса с акцией
     photos    { 'women-ru': '/media/….jpg' }               фото, которые отправляет ИИ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LHContent = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- текст из панели ↔ разметка сайта. HTML из панели не принимается: всё экранируется ---------- */
  const LINE_KEYS = ['hero_title_html']; // строки заголовка — отдельные блоки
  function toHtml(text, key) {
    const body = esc(text).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    return LINE_KEYS.includes(key)
      ? body.split('\n').map((l) => `<span class="line">${l}</span>`).join('')
      : body.replace(/\n/g, '<br>');
  }
  function toPlain(html) {
    return String(html)
      .replace(/<\/span>\s*<span class="line">/g, '\n').replace(/<br\s*\/?>/g, '\n')
      .replace(/<em>([\s\S]*?)<\/em>/g, '*$1*').replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, '\u00a0').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  }

  const PRICE_LISTS = ['women.alex', 'women.diode', 'men.alex', 'men.diode']; // DEKA — те же строки, что Candela
  const LISTS = ['complexes', 'faq', 'prep', 'contra', 'results'];

  const snapshot = (LH) => clone({
    uz: LH.uz, links: LH.links, prices: { women: { alex: LH.prices.women.alex, diode: LH.prices.women.diode }, men: LH.prices.men },
    ...Object.fromEntries(LISTS.map((k) => [k, LH[k]]))
  });

  const telHref = (phone) => 'tel:' + String(phone).replace(/[^\d+]/g, '');
  const mapUrl = (city, addr) => 'https://yandex.uz/maps/?text=' + encodeURIComponent(`${city}, ${addr}`);
  const CITY = { 1: 'Ташкент', 2: 'Ташкент', 3: 'Самарканд' };

  /* накладывает правки на LH; вызывать можно сколько угодно раз: каждый раз начинаем с исходных данных base */
  function apply(LH, base, values) {
    const v = values || {};
    const text = v.text || {};

    Object.keys(LH.uz).forEach((k) => { delete LH.uz[k]; });
    Object.assign(LH.uz, base.uz);
    Object.entries(text.uz || {}).forEach(([k, s]) => { LH.uz[k] = toHtml(s, k); });
    LH.ru = Object.fromEntries(Object.entries(text.ru || {}).map(([k, s]) => [k, toHtml(s, k)]));

    PRICE_LISTS.forEach((id) => {
      const [sex, dev] = id.split('.');
      const over = (v.price || {})[id] || {};
      // порядок и число строк не меняем: бот хранит выбранные зоны номерами строк
      LH.prices[sex][dev].splice(0, Infinity, ...clone(base.prices[sex][dev]).map((row) => {
        const o = over[row[0]];
        if (!o) return row;
        [row[1], row[2], row[3], row[5]] = o;
        return row;
      }));
    });
    LH.prices.women.deka = LH.prices.women.alex;

    LISTS.forEach((k) => { LH[k] = clone(k === 'complexes' || v[k] === undefined ? base[k] : v[k]); });
    (v.complexes || []).forEach((sum, i) => { if (LH.complexes[i]) LH.complexes[i][1] = sum; });

    const c = v.contacts || {};
    Object.assign(LH.links, base.links);
    if (c.phone) { LH.links.phoneLabel = c.phone; LH.links.phone = telHref(c.phone).slice(4); }
    if (c.phone2) LH.links.phone2Label = c.phone2;
    if (c.telegram) LH.links.telegram = c.telegram;
    if (c.instagram) LH.links.instagram = c.instagram;

    LH.hiddenSections = clone(v.hidden || []);
    LH.promo = clone(v.promo || null);
    LH.photos = clone(v.photos || {});
    return LH;
  }

  const visible = (list) => (list || []).filter((r) => !r[5]);

  /* акция показывается до конца указанного дня по Ташкенту (UTC+5) */
  function promoActive(p, now) {
    if (!p || !p.on || !p.ru) return false;
    return !p.until || new Date((now || Date.now()) + 5 * 3600 * 1000).toISOString().slice(0, 10) <= p.until;
  }

  return { clone, esc, toHtml, toPlain, snapshot, apply, visible, promoActive, telHref, mapUrl, CITY, PRICE_LISTS };
});

/* Laser House — содержимое сайта: исходные данные (assets/js/data.js) + правки из панели /ai.
   Правки лежат в Redis: site:cfg (только отличия), site:cfg:v:N (версии), site:cfg:log (журнал), site:img:ID (фото).
   Сайт берёт их через api/site.js, бот и ИИ — через sync(): цены, адреса и вопросы везде одни. */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const store = require('./_store');
const content = require('../assets/js/content.js');

function loadSiteData() {
  const ctx = {};
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'data.js'), 'utf8'), ctx);
  return ctx.LH;
}
const LH = loadSiteData();
const base = content.snapshot(LH);
content.apply(LH, base, {});

const CFG = 'site:cfg';
const LOG = 'site:cfg:log';
const versionKey = (rev) => `site:cfg:v:${rev}`;
const imgKey = (id) => `site:img:${id}`;
const KEEP_VERSIONS = 30;

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const saved = async () => (await store.get(CFG)) || { rev: 0, values: {} };

/* ---------- бот и ИИ: перед каждым сообщением подтягиваем свежие правки ---------- */
let appliedRev = 0;
let baseBranches = null;
async function sync(BRANCHES) {
  const cfg = await saved();
  if (cfg.rev === appliedRev) return;
  baseBranches = baseBranches || content.clone(BRANCHES);
  content.apply(LH, base, cfg.values);
  const t = cfg.values.text || {};
  const c = cfg.values.contacts || {};
  for (const n of [1, 2, 3]) {
    const b = Object.assign(BRANCHES[n], content.clone(baseBranches[n]));
    for (const lang of ['ru', 'uz']) {
      const own = t[lang] || {};
      const flat = (s) => s.replace(/\*/g, '').replace(/\n/g, ' ').trim();
      if (own[`br${n}_name`]) b[lang].name = flat(own[`br${n}_name`]);
      if (own[`br${n}_addr`]) b[lang].addr = flat(own[`br${n}_addr`]);
      if (own[`br${n}_land`]) b[lang].land = flat(own[`br${n}_land`]).replace(/^(ориентир|mo.ljal)\s*:\s*/i, '');
    }
    if ((t.ru || {})[`br${n}_addr`]) b.map = content.mapUrl(content.CITY[n], b.ru.addr);
    if (n === 3 ? c.phone2 : c.phone) b.phone = n === 3 ? c.phone2 : c.phone;
  }
  appliedRev = cfg.rev;
}

/* ---------- проверка правок из панели: неизвестное отбрасываем, ошибочное не сохраняем ---------- */
const SECTIONS = ['trust', 'bye', 'lasers', 'quiz', 'prices', 'course', 'results', 'pain', 'shy', 'prep', 'contra', 'reviews', 'faq', 'cert', 'branches', 'final'];
const PHOTOS = ['women-ru', 'women-uz', 'men-ru', 'men-uz', 'deka-complex-ru', 'deka-complex-uz', 'phototypes'];
const MEDIA = /^\/media\/[a-f0-9]{24}\.(jpg|webp)$/;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const str = (v, max, what) => {
  const s = String(v == null ? '' : v).replace(/\r\n/g, '\n').trim();
  if (s.length > max) throw fail(`${what}: слишком длинный текст, максимум ${max} символов.`);
  return s;
};
/* текст на двух языках: без русского нельзя, без узбекского показываем русский */
function pair(v, max, what) {
  const ru = str(v && v.ru, max, what);
  if (!ru) throw fail(`${what}: заполните русский текст.`);
  return { ru, uz: str(v && v.uz, max, what) || ru };
}
const sum = (v, what) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1000 || n > 100000000) throw fail(`${what}: укажите цену целым числом в сумах, например 250000.`);
  return n;
};
function items(list, min, max, what) {
  if (!Array.isArray(list) || list.length < min || list.length > max) throw fail(`${what}: должно быть от ${min} до ${max}.`);
  return list;
}

const CLEAN = {
  text(v) {
    const out = {};
    for (const lang of ['ru', 'uz']) {
      const entries = Object.entries((v && v[lang]) || {}).filter(([k]) => /^[a-z0-9_]{1,40}$/.test(k));
      if (entries.length > 400) throw fail('Слишком много текстов.');
      if (entries.length) out[lang] = Object.fromEntries(entries.map(([k, s]) => [k, str(s, 2000, 'Текст страницы')]));
    }
    return Object.keys(out).length ? out : undefined;
  },
  price(v) {
    const out = {};
    for (const id of content.PRICE_LISTS) {
      const [sex, dev] = id.split('.');
      const rows = base.prices[sex][dev];
      const over = {};
      for (const row of rows) {
        const o = v && v[id] && v[id][row[0]];
        if (!Array.isArray(o)) continue;
        const name = `«${LH.zones[row[0]].ru}»`;
        const mins = Number(o[0]);
        if (!Number.isInteger(mins) || mins < 0 || mins > 600) throw fail(`${name}: время — целое число минут.`);
        const price = sum(o[1], name);
        const old = o[2] ? sum(o[2], `${name}, цена без скидки`) : null;
        if (old && old <= price) throw fail(`${name}: цена без скидки должна быть больше цены со скидкой.`);
        const next = [mins, price, old, o[3] ? 1 : 0];
        if (!same(next, [row[1], row[2], row[3] || null, 0])) over[row[0]] = next;
      }
      if (rows.every((r) => over[r[0]] && over[r[0]][3])) throw fail('В каждом прайсе должна остаться хотя бы одна зона.');
      if (Object.keys(over).length) out[id] = over;
    }
    return Object.keys(out).length ? out : undefined;
  },
  complexes(v) {
    const list = items(v, base.complexes.length, base.complexes.length, 'Комплексы').map((x) => sum(x, 'Комплекс DEKA'));
    return same(list, base.complexes.map((c) => c[1])) ? undefined : list;
  },
  faq: (v) => items(v, 1, 40, 'Вопросы').map((f) => ({ q: pair(f.q, 300, 'Вопрос'), a: pair(f.a, 3000, 'Ответ') })),
  prep: (v) => items(v, 1, 8, 'Этапы подготовки').map((p) => {
    const list = (lang) => ((p.items && p.items[lang]) || []).map((x) => str(x, 500, 'Подготовка')).filter(Boolean);
    const ru = list('ru');
    if (!ru.length || ru.length > 15) throw fail('Подготовка: в каждом этапе от 1 до 15 пунктов.');
    return { ...pair(p, 80, 'Название этапа'), items: { ru, uz: list('uz').length ? list('uz') : ru } };
  }),
  contra(v) {
    const list = (lang) => ((v && v[lang]) || []).map((x) => str(x, 800, 'Противопоказания')).filter(Boolean);
    const ru = list('ru');
    if (!ru.length || ru.length > 40) throw fail('Противопоказания: от 1 до 40 пунктов.');
    return { ru, uz: list('uz').length ? list('uz') : ru };
  },
  results: (v) => items(v, 1, 30, 'Фото «до и после»').map((r) => {
    const own = base.results.find((b) => b.src === r.src && b.full === r.full);
    if (!own && !(MEDIA.test(r.src) && MEDIA.test(r.full))) throw fail('Фото не загрузилось, добавьте его ещё раз.');
    return { src: r.src, full: r.full, ...pair(r, 80, 'Подпись к фото') };
  }),
  contacts(v) {
    const out = {};
    for (const [k, was] of [['phone', base.links.phoneLabel], ['phone2', base.links.phone2Label]]) {
      const s = str(v && v[k], 30, 'Телефон');
      if (!s || s === was) continue;
      if (!/^\+[\d\s()-]+$/.test(s) || !/^\d{9,15}$/.test(s.replace(/\D/g, ''))) throw fail('Телефон — в международном формате, например +998 90 123-45-67.');
      out[k] = s;
    }
    for (const [k, re, ex] of [['telegram', /^https:\/\/t\.me\/[\w+/-]+$/, 'https://t.me/laserhouse_uz'], ['instagram', /^https:\/\/(www\.)?instagram\.com\/[\w.]+\/?$/, 'https://www.instagram.com/laserhouse_uz/']]) {
      const s = str(v && v[k], 120, 'Ссылка');
      if (!s || s === base.links[k]) continue;
      if (!re.test(s)) throw fail(`Ссылка должна выглядеть так: ${ex}`);
      out[k] = s;
    }
    return Object.keys(out).length ? out : undefined;
  },
  hidden(v) {
    const list = SECTIONS.filter((id) => Array.isArray(v) && v.includes(id));
    return list.length ? list : undefined;
  },
  promo(v) {
    if (!v || (!v.on && !v.ru && !v.uz)) return undefined;
    const ru = str(v.ru, 300, 'Акция');
    if (v.on && !ru) throw fail('Акция включена, но текста нет.');
    const url = str(v.url, 300, 'Ссылка акции');
    if (url && !/^(https:\/\/[^\s"'<>]+|#[\w-]+)$/.test(url)) throw fail('Ссылка акции должна начинаться с https://');
    const until = str(v.until, 10, 'Дата');
    if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) throw fail('Дата окончания акции указана неверно.');
    return { on: !!v.on, ru, uz: str(v.uz, 300, 'Акция'), url, until, ai: !!v.ai };
  },
  photos(v) {
    const out = {};
    for (const key of PHOTOS) if (v && MEDIA.test(v[key]) && v[key].endsWith('.jpg')) // Instagram не принимает WebP
      out[key] = v[key];
    return Object.keys(out).length ? out : undefined;
  }
};

function clean(values) {
  const out = {};
  for (const [key, fn] of Object.entries(CLEAN)) {
    if (!values || values[key] == null) continue;
    const v = fn(values[key]);
    if (v !== undefined && !(key in base && same(v, base[key]))) out[key] = v;
  }
  return out;
}

/* ---------- сохранение: каждая публикация — новая версия, к любой можно вернуться ---------- */
async function write(cur, values, by, note) {
  const changed = Object.keys(CLEAN).filter((k) => !same(cur.values[k], values[k]));
  if (!changed.length) return;
  const rev = cur.rev + 1;
  const at = new Date().toISOString();
  await store.set(versionKey(rev), values);
  await store.set(CFG, { rev, at, by, values });
  const log = [{ rev, at, by, note: String(note || '').slice(0, 200), changed }, ...((await store.get(LOG)) || [])];
  await store.set(LOG, log.slice(0, KEEP_VERSIONS));
  await Promise.all(log.slice(KEEP_VERSIONS).map((e) => store.del(versionKey(e.rev))));
}
async function current(baseRev) {
  const cur = await saved();
  if (baseRev !== cur.rev) throw fail('Сайт только что изменил другой администратор. Обновите страницу, чтобы не затереть его правки.', 409);
  return cur;
}
async function save({ values, baseRev, by, note }) {
  await write(await current(baseRev), clean(values), by, note);
}
async function restore({ rev, baseRev, by }) {
  const cur = await current(baseRev);
  const values = Number(rev) === 0 ? {} : await store.get(versionKey(Number(rev)));
  if (!values) throw fail('Эта версия уже удалена из истории.', 404);
  await write(cur, values, by, Number(rev) === 0 ? 'Возврат к исходному сайту' : `Откат к версии №${rev}`);
}
async function panelState() {
  const cfg = await saved();
  return { rev: cfg.rev, at: cfg.at || null, by: cfg.by || null, values: cfg.values, log: (await store.get(LOG)) || [] };
}

/* ---------- фото: панель уже сжала их в браузере, здесь проверяем и кладём в Redis ---------- */
const MAX_IMG = 700 * 1024; // запрос к Redis вместе с base64 остаётся меньше 1 МБ
async function upload(dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/(?:jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
  const buf = m && Buffer.from(m[1], 'base64');
  const ext = buf && (buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'jpg'
    : buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP' ? 'webp' : null);
  if (!ext) throw fail('Не получилось прочитать фото. Подойдут JPG, PNG и WebP.');
  if (buf.length > MAX_IMG) throw fail('Фото слишком большое.');
  const id = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24);
  await store.set(imgKey(id), { ext, data: buf.toString('base64') });
  return `/media/${id}.${ext}`;
}
async function image(file) {
  const m = String(file || '').match(/^([a-f0-9]{24})\.(jpg|webp)$/);
  const img = m && await store.get(imgKey(m[1]));
  return img && img.ext === m[2] ? { type: img.ext === 'jpg' ? 'image/jpeg' : 'image/webp', body: Buffer.from(img.data, 'base64') } : null;
}

module.exports = { LH, sync, saved, save, restore, panelState, upload, image, PHOTOS, promoActive: content.promoActive, visible: content.visible, _clean: clean };

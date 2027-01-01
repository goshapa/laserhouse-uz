/* Laser House — токен Instagram (Instagram Login): отдаёт действующий и сам его продлевает.
   Токен Meta живёт 60 дней. Раз в неделю меняем его на свежий и храним в Redis; проверка идёт при каждом
   вебхуке Instagram и при открытии панели /ai. Условия Meta: токену не меньше 24 часов и он ещё не истёк —
   истёкший продлить нельзя, тогда нужен новый токен в IG_ACCESS_TOKEN.
   https://developers.facebook.com/docs/instagram-platform/reference/refresh_access_token

   Ключи Redis (HASH — отпечаток IG_ACCESS_TOKEN):
     ig:token:HASH       — { token, refreshedAt, expiresAt }. Запись привязана к значению из env:
                           вписали новый токен — отпечаток другой, и старая запись больше не используется
     ig:token:try:HASH   — попытка продления: пока ключ жив, другие запросы не продлевают
     ig:token:alert      — админам уже написали об ошибке
   При Unified Login (задан IG_ACCOUNT_ID) берём токен только из env и ничего не продлеваем. */
'use strict';

const crypto = require('crypto');
const store = require('./_store');
const { notifyAdmins } = require('./bot')._internal;

const DAY = 24 * 3600;
const REFRESH_AFTER_MS = 7 * DAY * 1000;
const RETRY_SEC = 3600;       // после неудачи пробуем снова не раньше чем через час
const RECORD_TTL = 90 * DAY;  // дольше жизни токена; записи от прежних токенов исчезают сами

const envToken = () => String(process.env.IG_ACCESS_TOKEN || '').trim();
const hashOf = (env) => crypto.createHash('sha256').update(env).digest('hex').slice(0, 16);
const renewable = () => !!envToken() && !process.env.IG_ACCOUNT_ID && store.persistent();

/* Meta иногда повторяет токен в тексте ошибки — в логи он попасть не должен */
const scrub = (text) => String(text).replace(/[A-Za-z0-9_-]{40,}/g, '[скрыто]');

let last = null; // { hash, token } — на случай, если Redis временно не отвечает

async function getToken() {
  const env = envToken();
  if (!renewable()) return env;
  const hash = hashOf(env);
  try {
    const rec = await store.get(`ig:token:${hash}`);
    last = { hash, token: (rec && rec.token) || env };
  } catch (e) {
    console.error('[ig-token] read', scrub(e.message));
  }
  return last && last.hash === hash ? last.token : env;
}

async function requestRefresh(token) {
  const q = new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token });
  let res;
  try {
    res = await fetch(`https://graph.instagram.com/refresh_access_token?${q}`, { signal: AbortSignal.timeout(10000) });
  } catch (e) {
    throw new Error(`нет ответа Meta (${e.name})`); // исходная ошибка может содержать адрес с токеном
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error || !json.access_token) {
    const err = json.error || {};
    throw new Error(`HTTP ${res.status}, code ${err.code || '—'}/${err.error_subcode || '—'}: ${scrub(err.message || 'нет токена в ответе')}`);
  }
  return { token: json.access_token, expiresIn: Number(json.expires_in) || 60 * DAY };
}

/* новый токен терять нельзя: неизвестно, действует ли ещё старый */
async function save(key, rec) {
  for (let i = 1; ; i++) {
    try { return await store.set(key, rec, RECORD_TTL); } catch (e) {
      if (i === 3) throw new Error('не удалось сохранить новый токен в Redis');
      await new Promise((r) => setTimeout(r, 300 * i));
    }
  }
}

async function alertAdmins(rec) {
  if (!(await store.once('ig:token:alert', DAY))) return;
  const until = rec && new Date(rec.expiresAt).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' });
  const lines = ['⚠️ <b>Не удалось продлить доступ к Instagram</b>', ''];
  if (!rec) lines.push('Если токен выпущен меньше суток назад, это нормально: Meta продлевает его только через 24 часа.', '');
  else if (rec.expiresAt > Date.now()) lines.push(`Текущий токен действует до ${until}.`, '');
  else lines.push(`Токен истёк ${until}, ИИ не может отвечать в Директе.`, '');
  lines.push('Попытки повторяются сами, не чаще раза в час. Если сообщение придёт и завтра, выпустите новый токен в Meta (Instagram API → Generate token), впишите его в Vercel в IG_ACCESS_TOKEN и сделайте новый деплой.');
  try { await notifyAdmins(lines.join('\n')); } catch (e) {
    await store.del('ig:token:alert'); // не дошло — напишем при следующей попытке
    throw e;
  }
}

/* Продлить токен, если пора. Ошибок наружу не бросает: ответы клиентам от продления не зависят */
async function refreshIfDue() {
  if (!renewable()) return;
  try {
    const env = envToken();
    const hash = hashOf(env);
    const key = `ig:token:${hash}`;
    const due = (r) => !r || Date.now() - r.refreshedAt > REFRESH_AFTER_MS;
    if (!due(await store.get(key))) return;
    // ключ не снимаем: он и замок от одновременного продления, и пауза между попытками
    if (!(await store.once(`ig:token:try:${hash}`, RETRY_SEC))) return;
    const rec = await store.get(key); // пока брали замок, токен мог продлить другой запрос
    if (!due(rec)) return;
    try {
      const fresh = await requestRefresh((rec && rec.token) || env);
      last = { hash, token: fresh.token };
      const now = Date.now();
      await save(key, { token: fresh.token, refreshedAt: now, expiresAt: now + fresh.expiresIn * 1000 });
      console.log(`[ig-token] refreshed, expires in ${Math.round(fresh.expiresIn / DAY)} days`);
    } catch (e) {
      console.error('[ig-token] refresh failed:', e.message);
      await alertAdmins(rec);
    }
  } catch (e) {
    console.error('[ig-token]', scrub(e.message));
  }
}

module.exports = { getToken, refreshIfDue, scrub };

/* Laser House — открытые данные сайта (без входа, только чтение):
     /site-data.js    правки из панели для первой отрисовки страницы
     /site.json       то же для открытых страниц: они сами спрашивают, нет ли правок
     /media/ID.jpg    фото, загруженные в панели
   Ответы живут в кэше CDN, поэтому посетители не нагружают ни функцию, ни Redis. */
'use strict';

const site = require('./_site');

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  const q = req.query || {};
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    if (q.img) {
      const img = await site.image(q.img);
      if (!img) { res.setHeader('Cache-Control', 'no-store'); return res.status(404).end(); }
      // имя файла — отпечаток содержимого: новое фото получает новый адрес
      res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
      res.setHeader('Content-Type', img.type);
      return res.status(200).send(img.body);
    }
    const { rev, values } = await site.saved();
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    if (q.js) {
      res.setHeader('CDN-Cache-Control', 'public, max-age=5, stale-while-revalidate=86400');
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      return res.status(200).send(`window.LH_SITE=${JSON.stringify({ rev, values })};window.lhOnSite&&window.lhOnSite(window.LH_SITE);`);
    }
    res.setHeader('CDN-Cache-Control', 'public, max-age=2');
    return res.status(200).json({ rev, values });
  } catch (e) {
    // база недоступна: сайт остаётся с тем, что уже показывает
    console.error('[site]', e);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).end();
  }
};

'use strict';
/* Builds the published site into dist/ (Vercel runs it on every push; see vercel.json).
   - every photo in the pages: AVIF and WebP in several widths, srcset, sizes, width/height and lazy loading
   - logos: WebP at up to about twice their size on screen
   - CSS: one minified file per page set, the first screen's rules inline, the rest loaded without blocking
   - JS minified; everything under /static/ carries a content hash in its name, so it can be cached for a year
   A new photo only needs its JPG in assets/img and <picture><img src="assets/img/name.jpg" alt="..." sizes="..."></picture>. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
const esbuild = require('esbuild');
const BeastiesModule = require('beasties');
const Beasties = BeastiesModule.default || BeastiesModule;

const root = path.resolve(__dirname, '..');
const out = path.resolve(process.env.SITE_OUT || path.join(root, 'dist'));
const cache = path.resolve(process.env.SITE_CACHE || path.join(root, 'node_modules/.cache/ja-site'));
if (out === root || root.startsWith(out + path.sep)) throw new Error('Pasta de saída inválida: ' + out);

const PHOTO_WIDTHS = [320, 480, 640, 800, 960, 1200, 1440];
const hash = data => crypto.createHash('sha256').update(data).digest('hex').slice(0, 10);
const source = file => path.join(root, file);
const read = file => fs.readFileSync(source(file), 'utf8').replace(/\r\n/g, '\n');
const local = url => decodeURIComponent(url.replace(/^\//, '').replace(/[?#].*$/, ''));

function emit(name, ext, data) {
  const url = '/static/' + name + '.' + hash(data) + '.' + ext;
  const target = path.join(out, url);
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.writeFileSync(target, data);
  return url;
}
// Encoding is the slow part: results are kept by content, width and settings.
async function cached(key, make) {
  const file = path.join(cache, hash(key));
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const data = await make();
  fs.mkdirSync(cache, {recursive: true});
  fs.writeFileSync(file, data);
  return data;
}
const once = new Map();
const memo = (key, make) => { if (!once.has(key)) once.set(key, make()); return once.get(key); };

const encoders = {
  avif: image => image.avif({quality: 52, effort: 5}),
  webp: image => image.webp({quality: 74, effort: 5, smartSubsample: true})
};
function photo(file) {
  return memo('photo ' + file, async () => {
    const data = fs.readFileSync(source(file));
    const meta = await sharp(data).metadata();
    const name = path.basename(file).replace(/\.\w+$/, '');
    const widths = PHOTO_WIDTHS.filter(width => width < meta.width * .9).concat(Math.min(meta.width, 1600));
    const variant = (width, format) => cached([hash(data), width, format, 'v1'].join(), () =>
      encoders[format](sharp(data).resize({width, withoutEnlargement: true})).toBuffer());
    const set = async format => (await Promise.all(widths.map(async width =>
      emit('img/' + name + '-' + width, format, await variant(width, format)) + ' ' + width + 'w'))).join(', ');
    const [avif, webp] = await Promise.all([set('avif'), set('webp')]);
    // Browsers without AVIF and WebP get one mid-size JPG.
    const jpg = await cached([hash(data), 'jpg', 'v1'].join(), () => sharp(data).resize({width: 960, withoutEnlargement: true}).jpeg({quality: 78, mozjpeg: true}).toBuffer());
    return {avif, webp, jpg: emit('img/' + name, 'jpg', jpg), width: meta.width, height: meta.height};
  });
}
function logo(file, widths) {
  return memo('logo ' + file + widths, async () => {
    const data = fs.readFileSync(source(file));
    const meta = await sharp(data).metadata();
    const name = path.basename(file).replace(/\.\w+$/, '');
    const list = [...new Set(widths.map(width => Math.min(Math.round(width), meta.width)))].sort((a, b) => a - b);
    const set = async (format, encode) => (await Promise.all(list.map(async width => emit('img/' + name + '-' + width, format,
      await cached([hash(data), width, 'logo', format, 'v2'].join(), () => encode(sharp(data).resize({width})))) + ' ' + width + 'w'))).join(', ');
    // Full colour resolution (4:4:4): thin coloured lettering stays sharp.
    const avif = await set('avif', image => image.avif({quality: 60, effort: 6, chromaSubsampling: '4:4:4'}).toBuffer());
    const webp = await set('webp', image => image.webp({quality: 86, alphaQuality: 90, effort: 6, smartSubsample: true}).toBuffer());
    return {avif, webp, src: webp.split(', ').at(Math.min(1, list.length - 1)).split(' ')[0], width: meta.width, height: meta.height};
  });
}

const attribute = (tag, name) => (tag.match(new RegExp('\\s' + name + '="([^"]*)"')) || [])[1];
const without = (tag, ...names) => names.reduce((result, name) => result.replace(new RegExp('\\s' + name + '="[^"]*"'), ''), tag);
const withAttributes = (tag, values) => tag.replace(/\s*\/?>$/, '') + Object.entries(values).map(([name, value]) => ' ' + name + '="' + value + '"').join('') + '>';
async function replaceAsync(text, pattern, replace) {
  const results = await Promise.all([...text.matchAll(pattern)].map(match => replace(...match)));
  return text.replace(pattern, () => results.shift());
}
async function pictureTag(html) {
  const img = html.match(/<img\b[^>]*>/)[0];
  const file = local(attribute(img, 'src'));
  const result = await photo(file);
  const sizes = attribute(img, 'sizes') || attribute(html.match(/<source\b[^>]*>/)?.[0] || '', 'sizes') || '100vw';
  const eager = attribute(img, 'fetchpriority') === 'high';
  const tag = withAttributes(without(img, 'src', 'sizes', 'width', 'height', 'loading', 'decoding'), {
    src: result.jpg, width: result.width, height: result.height, decoding: 'async', ...(eager ? {} : {loading: 'lazy'})
  });
  const preload = eager ? '<link rel="preload" as="image" type="image/avif" imagesrcset="' + result.avif + '" imagesizes="' + sizes + '" fetchpriority="high">' : '';
  return {
    preload,
    html: html.match(/<picture\b[^>]*>/)[0] + '<source type="image/avif" srcset="' + result.avif + '" sizes="' + sizes + '"><source type="image/webp" srcset="' +
      result.webp + '" sizes="' + sizes + '">' + tag + '</picture>'
  };
}
// Client and partner logos take their height from --h, which grows with the window from 1500px on (css/polish.css, 42 and 43).
async function logoTag(tag, height) {
  const file = local(attribute(tag, 'src'));
  const meta = await sharp(source(file)).metadata();
  let base, sizes;
  if (height) {
    base = height * meta.width / meta.height;
    const phone = file.includes('/cliente-') ? .76 : 1;
    sizes = '(max-width: 760px) ' + Math.ceil(base * phone) + 'px, clamp(' + Math.ceil(base) + 'px, ' + (base / 15).toFixed(2) + 'vw, ' + Math.ceil(base * 1.8) + 'px)';
  } else {
    base = 230;
    sizes = attribute(tag, 'sizes') || '(max-width: 1199px) 232px, (max-width: 1560px) 344px, 400px';
  }
  // The company logo is up to 387px wide on screen: two larger files keep it sharp on retina displays.
  const result = await logo(file, [base, base * 1.5, base * 2, ...(height ? [] : [base * 3, base * 3.4])]);
  return '<picture class="logo"><source type="image/avif" srcset="' + result.avif + '" sizes="' + sizes + '">' +
    withAttributes(without(tag, 'src', 'sizes', 'width', 'height'), {src: result.src, srcset: result.webp, sizes, width: result.width, height: result.height}) + '</picture>';
}
async function images(html) {
  const preloads = [];
  html = await replaceAsync(html, /<picture\b[^>]*>[\s\S]*?<\/picture>/g, async match => {
    const result = await pictureTag(match);
    if (result.preload) preloads.push(result.preload);
    // Marked, so the single-image passes below leave it alone.
    return result.html.replace(/<img\b/, '<img data-pronta');
  });
  html = await replaceAsync(html, /(<li style="--h:([\d.]+)"[^>]*>|<li[^>]* style="--h:([\d.]+)"[^>]*>)(<img\b[^>]*>)/g, async (match, item, first, second, tag) =>
    item + (await logoTag(tag, Number(first || second))).replace('<img', '<img data-pronta'));
  html = await replaceAsync(html, /<img\b(?! data-pronta)[^>]*>/g, async tag => {
    const src = attribute(tag, 'src') || '';
    if (/assets\/logos\//.test(src)) return logoTag(tag, Number((attribute(tag, 'style') || '').match(/--h:([\d.]+)/)?.[1] || 0));
    if (/assets\/img\//.test(src)) return (await pictureTag('<picture>' + tag + '</picture>')).html;
    return tag;
  });
  html = html.replace(/<img data-pronta/g, '<img');
  return preloads.length ? html.replace('<!-- estilos -->', preloads[0] + '\n<!-- estilos -->') : html;
}

function stylesheet(files) {
  return memo('css ' + files, () => {
    const css = files.map(file => read(file).replace(/url\((["']?)([^)"']+)\1\)/g, (match, quote, url) => {
      if (/^(#|data:|https?:)/.test(url)) return match;
      const asset = path.join(path.dirname(source(file)), url.replace(/[?#].*$/, ''));
      return 'url(' + emit('fonts/' + path.basename(asset).replace(/\.\w+$/, ''), path.extname(asset).slice(1), fs.readFileSync(asset)) + ')';
    })).join('\n');
    const code = esbuild.transformSync(css, {loader: 'css', minify: true, target: ['chrome100', 'safari15', 'firefox100']}).code.trim();
    return {code, url: emit('site', 'css', code)};
  });
}
// The rules the first screen needs, found by matching them against its markup alone.
async function critical(html, css) {
  const body = html.match(/<body[^>]*>/)[0];
  const sections = html.match(/<main[^>]*>[\s\S]*<\/main>/)[0];
  const isHome = !/class="service-page"/.test(body);
  const parts = sections.split(/(?=\n\s*<section\b)/);
  const fold = parts.slice(0, isHome ? 4 : 3).join('');
  const header = html.slice(html.indexOf(body) + body.length, html.indexOf('<main'));
  const actions = html.slice(html.indexOf('</footer>') + 9, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
  const engine = new Beasties({path: out, preload: false, pruneSource: false, reduceInlineStyles: false, inlineThreshold: 0, fonts: false, keyframes: 'critical', logLevel: 'silent'});
  engine.getCssAsset = () => css.code;
  const page = '<!DOCTYPE html><html lang="pt-BR" class="js hero-cta-visible"><head><link rel="stylesheet" href="/x.css"></head>' + body + header + fold + '</main>' + actions + '</body></html>';
  const result = await engine.process(page);
  const rules = (result.match(/<style[^>]*>([\s\S]*?)<\/style>/) || [])[1];
  if (!rules || rules.length < 4000 || rules.length > css.code.length * .8) throw new Error('CSS da primeira tela fora do esperado: ' + (rules || '').length);
  // The font files are declared here as well, so the first paint can already use them.
  const faces = css.code.match(/@font-face\{[^}]*\}/g) || [];
  return esbuild.transformSync(faces.join('') + rules.replace(/@font-face\s*\{[^}]*\}/g, ''), {loader: 'css', minify: true}).code.trim();
}

async function page(file) {
  let html = read(file);
  const links = [...html.matchAll(/<link rel="stylesheet" href="(\/?css\/[^"]+)">\n?/g)];
  const css = stylesheet(links.map(match => local(match[1])));
  html = html.replace(links[0][0], '<!-- estilos -->\n');
  for (const match of links.slice(1)) html = html.replace(match[0], '');
  const font = css.code.match(/\/static\/fonts\/[^)"']+/)[0];
  html = html.replace(/<link rel="preload" as="font"[^>]*>/, '<link rel="preload" as="font" type="font/woff2" href="' + font + '" crossorigin>');
  if (!html.includes(font)) throw new Error('Preload da fonte ausente em ' + file);
  html = await images(html);
  html = html.replace(/<script src="(\/?js\/[^"]+)"/g, (match, src) => {
    const name = local(src);
    return '<script src="' + memo('js ' + name, () => {
      const code = read(name).replace(/(['"])\/?data\/cities\.json[^'"]*\1/g, () => JSON.stringify(emit('data/cities', 'json', JSON.stringify(JSON.parse(read('data/cities.json'))))));
      return emit('js/' + path.basename(name, '.js'), 'js', esbuild.transformSync(code, {loader: 'js', minify: true, target: 'es2018'}).code.trim());
    }) + '"';
  });
  const first = await critical(html, css);
  /* The full sheet arrives without blocking the first paint. A link to a section further down (#cotacao) would land in the
     wrong place while the page is still without style, so those visits load the sheet the usual, blocking way. */
  html = html.replace('<!-- estilos -->', () => '<style>' + first + '</style>\n' +
    '<script>if(location.hash)document.write(\'<link rel="stylesheet" href="' + css.url + '">\')</script>\n' +
    '<link rel="stylesheet" href="' + css.url + '" media="print" onload="this.media=\'all\'">\n' +
    '<noscript><link rel="stylesheet" href="' + css.url + '"></noscript>');
  html = html.replace(/<!--(?!\[)[\s\S]*?-->\n?/g, '').replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n');
  const target = path.join(out, file);
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.writeFileSync(target, html);
  console.log(file, Math.round(html.length / 1024) + ' KiB, CSS da primeira tela ' + (first.length / 1024).toFixed(1) + ' de ' + (css.code.length / 1024).toFixed(1) + ' KiB');
}

(async () => {
  const start = Date.now();
  fs.rmSync(path.join(out, 'static'), {recursive: true, force: true});
  fs.mkdirSync(out, {recursive: true});
  // Originals stay at their addresses: share images, structured data and links that search engines already know.
  fs.cpSync(source('assets'), path.join(out, 'assets'), {recursive: true});
  for (const file of ['robots.txt', 'sitemap.xml']) fs.copyFileSync(source(file), path.join(out, file));
  const pages = ['index.html', '404.html', 'privacidade.html', ...fs.readdirSync(source('servicos')).filter(name => name.endsWith('.html')).map(name => 'servicos/' + name)];
  for (const file of pages) await page(file);
  console.log('Pronto em ' + ((Date.now() - start) / 1000).toFixed(1) + 's: ' + out);
})().catch(error => { console.error(error); process.exit(1); });

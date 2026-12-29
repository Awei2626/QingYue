// Run from QingYueLocal with a known v1 APK in the project root, after assembleRelease.
import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { chromium } from "playwright";
const load = async file => JSZip.loadAsync(fs.readFileSync(file));
let apk = await load("../QingYue-1.0.0.apk");
const upgraded = await load("../app/build/outputs/apk/release/app-release.apk");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe"
});
const origin = "https://appassets.androidplatform.net";
const start = origin + "/index.html#/manager/home";
async function newLibrary() {
  const ctx = await browser.newContext({
    viewport: {
      width: 390,
      height: 820
    },
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36'
  });
  // WebView opens reader windows within the same host.
  await ctx.addInitScript(() => {
    window.open = url => {
      location.href = url;
      return window;
    };
  });
  await ctx.route("**/*", async route => {
    const u = new URL(route.request().url());
    if (u.origin !== origin) return route.abort();
    const file = apk.file("assets" + decodeURIComponent(u.pathname));
    if (!file) return route.fulfill({
      status: 404,
      body: ""
    });
    const ext = u.pathname.split(".").pop();
    const type = {
      js: 'text/javascript',
      mjs: 'text/javascript',
      css: 'text/css',
      html: 'text/html',
      wasm: 'application/wasm',
      json: 'application/json',
      png: 'image/png',
      svg: 'image/svg+xml'
    }[ext] || 'application/octet-stream';
    return route.fulfill({
      contentType: type,
      body: await file.async("nodebuffer")
    });
  });
  return ctx;
}
let ctx = await newLibrary();
const errors = [];
async function open() {
  const p = await ctx.newPage();
  p.on("pageerror", e => {
    console.warn(e.message);
    errors.push(e.message);
  });
  p.setDefaultTimeout(10000);
  await p.goto(start);
  return p;
}
async function epub() {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip");
  zip.file("META-INF/container.xml", '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  zip.file("book.opf", '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:test:local</dc:identifier><dc:title>EPUB测试</dc:title><dc:language>zh</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine><itemref idref="a"/></spine></package>');
  const wrap = body => '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>示例</title></head><body>' + body + '</body></html>';
  zip.file("a.xhtml", wrap('<h1>阅读测试</h1>' + '<p>在书架上找一本书。</p>'.repeat(100)));
  zip.file("nav.xhtml", wrap('<nav epub:type="toc"><ol><li><a href="a.xhtml">测试</a></li></ol></nav>'));
  return zip.generateAsync({
    type: "nodebuffer"
  });
}
function pdf() {
  const ops = "BT /F1 24 Tf 30 400 Td (QingYue PDF) Tj ET";
  const objects = ["/Type /Catalog /Pages 2 0 R", "/Type /Pages /Kids [3 0 R] /Count 1", "/Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R", "/Type /Font /Subtype /Type1 /BaseFont /Helvetica", "/Length " + ops.length];
  let data = "%PDF-1.4\n",
    table = "xref\n0 6\n0000000000 65535 f \n";
  objects.forEach((row, i) => {
    table += String(data.length).padStart(10, '0') + " 00000 n \n";
    data += i + 1 + " 0 obj\n<< " + row + " >>\n" + (i === 4 ? "stream\n" + ops + "\nendstream\n" : "") + "endobj\n";
  });
  return Buffer.from(data + table + "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + data.length + "\n%%EOF");
}
async function transfer(p) {
  return p.evaluate(() => new Promise((resolve, reject) => {
    const files = {};
    const {
      port1,
      port2
    } = new MessageChannel();
    let file;
    const timer = setTimeout(() => reject(Error("backup timeout")), 8000);
    port1.onmessage = ({
      data
    }) => {
      if (data.startsWith("put ")) {
        file = data.slice(4);
        files[file] = '';
      }
      if (data.startsWith("data ")) files[file] += atob(data.slice(5));
      if (data.startsWith("error ")) reject(Error(data));
      if (data === "done") {
        clearTimeout(timer);
        const index = JSON.parse(new TextDecoder().decode(Uint8Array.from(files['QingYue-v1.json'], s => s.charCodeAt(0))));
        resolve({
          index,
          names: Object.keys(files),
          files
        });
        return;
      }
      port1.postMessage("ok");
    };
    window.dispatchEvent(new MessageEvent("message", {
      data: "local-backup",
      ports: [port2]
    }));
  }));
}
let p;
try {
  p = await open();
  await p.locator(".ms-empty .ms-primary").waitFor();
  const sample = Array.from({
    length: 5
  }, (_, i) => "第" + (i + 1) + "章 测试章节\n" + Array.from({
    length: 150
  }, (_, j) => (process.env.REPEAT ? "" : j) + "晨光照进书房。小树开出新叶。\n").join("")).join("\n");
  await p.locator('.import-from-local input[type=file]').first().setInputFiles({
    name: '本地验证.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(sample)
  });
  await p.locator('.ms-more').first().click();
  await p.getByText('加入收藏', {
    exact: true
  }).click();
  await p.waitForFunction(() => JSON.parse(localStorage.favoriteBooks || '[]').length === 1);
  await p.locator('.ms-open').first().click();
  await p.waitForFunction(() => typeof window.readerTurn === 'function' && !!localStorage.recordLocation);
  await p.waitForTimeout(1000);
  await p.evaluate(() => window.readerTurn(1));
  await p.waitForTimeout(1000);
  await p.evaluate(() => window.readerTurn(1));
  await p.waitForTimeout(1200);
  await p.evaluate(() => window.readerTurn(0));
  await p.locator('[aria-label="添加书签"]').click();
  await p.locator('[aria-label="移除书签"]').waitFor();
  const old = await p.evaluate(() => JSON.parse(localStorage.recordLocation));
  console.log('v1 position', JSON.stringify(old).slice(0, 240));
  const favorites = await p.evaluate(() => localStorage.favoriteBooks);
  await p.close();
  if (!process.env.BASELINE) apk = upgraded;
  p = await open();
  await p.locator('.ms-open').first().waitFor();
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.recordLocation)), old);
  assert.equal(await p.evaluate(() => localStorage.favoriteBooks), favorites);
  await p.locator('.ms-more').first().click();
  await p.getByText('取消收藏', {
    exact: true
  }).waitFor();
  await p.locator('.ms-x').click();
  console.log("shelf restored", await p.locator('.ms-open').first().innerText());
  await p.locator('.ms-open').first().click();
  await p.waitForFunction(() => typeof window.readerTurn === 'function');
  await p.waitForTimeout(1800);
  const position = await p.evaluate(() => JSON.parse(localStorage.recordLocation));
  console.log("new position", JSON.stringify(position).slice(0, 240));
  const key = Object.keys(old)[0];
  assert.equal(position[key].percentage, old[key].percentage);
  assert.equal(position[key].xpath, old[key].xpath);
  await p.evaluate(() => window.readerTurn(0));
  await p.locator('[aria-label="移除书签"]').waitFor();
  await p.evaluate(() => window.readerBack());
  await p.waitForTimeout(400);
  await p.evaluate(() => window.readerTurn(1));
  await p.waitForTimeout(1300);
  const after = await p.evaluate(() => JSON.parse(localStorage.recordLocation));
  assert.ok(+after[key].percentage > +old[key].percentage);
  assert.deepEqual(errors, []);
  console.log("PASS old library, favorites, bookmark, position and next page");
  await p.close();
  p = await open();
  await p.locator('.ms-open').first().waitFor();
  const saved = await transfer(p);
  assert.equal(saved.index.positions[key].percentage, after[key].percentage);
  assert.equal(saved.index.bookmarks[0].bookKey, key);
  assert.ok(saved.names.some(name => name.endsWith('.txt')));
  console.log("PASS backup manifest, book and bookmark");
  if (!process.env.BASELINE) {
    // Match LocalBackup.java's ZIP entries, using an older position.
    const zip = new JSZip();
    const title = saved.names.find(name => name.endsWith('.txt'));
    zip.file('books/1-' + title, Buffer.from(saved.files[title], 'latin1'));
    zip.file('QingYue-v1.json', JSON.stringify({...saved.index, positions: old}));
    const backup = { name: 'local.zip', mimeType: 'application/zip',
      buffer: await zip.generateAsync({type:'nodebuffer', compression:'DEFLATE'}) };
    async function restoreZip(label) {
      const chooser = p.waitForEvent('filechooser');
      await p.getByText(label, {exact:true}).click();
      await (await chooser).setFiles(backup);
      await p.getByText('本地备份已恢复', {exact:true}).waitFor();
    }
    await p.locator('nav button').last().click();
    assert.equal(await p.getByText(/WebDAV/).count(), 0);
    await restoreZip('本地恢复');
    const merged = await transfer(p);
    assert.deepEqual(merged.index.positions, saved.index.positions);
    assert.deepEqual(merged.index.bookmarks, saved.index.bookmarks);
    assert.equal(merged.index.books.length, 1);
    await ctx.close();
    ctx = await newLibrary();
    p = await open();
    // A pre-existing OFD must survive a restore even though new imports are disabled.
    const legacyFile = Buffer.from("Archived OFD test payload");
    const legacy = {...saved.index.books[0], key: 'legacyOFD', name: 'Archive', format: 'OFD'};
    const positions = {...old, [legacy.key]: {percentage: 0.37, page: '12'}};
    zip.file('books/2-Archive.ofd', legacyFile);
    zip.file('QingYue-v1.json', JSON.stringify({
      ...saved.index, books: [...saved.index.books, legacy], positions,
      hashes: [...saved.index.hashes, createHash('sha256').update(legacyFile).digest('hex')]
    }));
    backup.buffer = await zip.generateAsync({type:'nodebuffer'});
    await restoreZip('从本地备份恢复');
    await p.locator('.ms-open').first().waitFor();
    const picker = p.locator('.import-from-local input[type=file]').first();
    assert.doesNotMatch(await picker.getAttribute('accept'), /ofd/i);
    await picker.setInputFiles({name:'New.OFD', mimeType:'application/ofd', buffer:legacyFile});
    await p.locator('.ms-open').filter({hasText:'Archive'}).first().click();
    await p.waitForTimeout(500);
    assert.ok(p.url().includes('/manager/'));
    const restored = await transfer(p);
    assert.equal(restored.index.books.length, 2);
    assert.equal(restored.files['Archive.ofd'], legacyFile.toString('latin1'));
    assert.equal(restored.files[title], saved.files[title]);
    assert.deepEqual(restored.index.positions, positions);
    assert.deepEqual(restored.index.bookmarks, saved.index.bookmarks);
    console.log('PASS disabled OFD import and preserved archived file and position');
    console.log('PASS local ZIP restore, no duplicate or progress rollback');
  }
  for (const [name, mimeType, buffer] of [['EPUB测试.epub', 'application/epub+zip', await epub()], ['PDF测试.pdf', 'application/pdf', pdf()]]) {
    await p.locator('.import-from-local input[type=file]').first().setInputFiles({
      name,
      mimeType,
      buffer
    });
    const card = p.locator('.ms-open').filter({
      hasText: name.slice(0, 3)
    });
    await card.first().click();
    await p.waitForFunction(() => typeof window.readerTurn === 'function');
    await p.waitForTimeout(1500);
    if (name.endsWith('epub')) assert.ok(await Promise.all(p.frames().map(f => f.locator("body").innerText({
      timeout: 1000
    }).catch(() => ''))).then(text => text.join('').includes('在书架上找一本书')));else await p.locator('canvas').filter({
      visible: true
    }).first().waitFor();
    console.log("PASS", name);
    await p.close();
    p = await open();
    await p.locator('.ms-open').first().waitFor();
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(e.message, p?.url(), (await p?.locator('body').innerText({
    timeout: 1200
  }).catch(() => '?'))?.slice(0, 200));
  process.exitCode = 1;
} finally {
  await browser.close();
}

import fs from "node:fs";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { chromium } from "playwright";

const release = "../app/build/outputs/apk/release/";
const apk = await JSZip.loadAsync(fs.readFileSync(process.argv[2] || release +
  (fs.existsSync(release + "app-release.apk") ? "app-release.apk" : "app-release-unsigned.apk")));
const origin = "https://appassets.androidplatform.net";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || (process.platform === "win32"
    ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined)
});
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 720 }, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36"
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const entry = apk.file("assets" + url.pathname);
    if (!entry) return route.fulfill({ status: 404, body: "" });
    const types = { html: "text/html", js: "text/javascript", css: "text/css",
      svg: "image/svg+xml", png: "image/png", wasm: "application/wasm" };
    await route.fulfill({ body: await entry.async("nodebuffer"),
      contentType: types[url.pathname.split(".").pop()] || "application/octet-stream" });
  });
  await page.goto(origin + "/index.html#/manager/home");
  await page.getByRole("button", { name: "我的", exact: true }).click();
  const open = page.getByRole("button", { name: "关于轻阅与开源许可" });
  await open.click();
  const modal = page.locator("dialog.qy-about[open]");
  const checkRepository = async container => {
    const link = container.getByRole("link", { name: /GitHub 源码/ });
    await link.waitFor();
    assert.equal(await link.getAttribute("href"), "https://github.com/Awei2626/QingYue");
  };
  await checkRepository(modal);
  const items = modal.locator(".qy-index button");
  const count = await items.count();
  assert.ok(count >= 17);
  for (let i = 0; i < count; i++) {
    const response = page.waitForResponse(r => r.request().resourceType() === "fetch");
    await items.nth(i).click();
    const r = await response;
    assert.equal(r.status(), 200, r.url());
    const asset = apk.file("assets" + new URL(r.url()).pathname);
    const expected = (await asset.async("string")).replace(/^\uFEFF/, "");
    assert.ok(expected.length > 30);
    await page.waitForFunction(length =>
      document.querySelector("dialog pre")?.textContent.length === length, expected.length);
    assert.equal(await modal.locator("pre").textContent(), expected);
    assert.ok(await modal.evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.equal(await page.evaluate(() => window.shelfBack()), true);
    await items.first().waitFor();
  }
  await modal.getByText("关闭", { exact: true }).click();
  await open.click();
  await modal.getByRole("button", { name: "隐私政策", exact: true }).click();
  await modal.locator("pre").filter({ hasText: "未加密" }).waitFor();
  await modal.getByText("返回", { exact: true }).click();
  await page.evaluate(() => window.shelfBack());
  await modal.waitFor({ state: "detached" });
  assert.equal(await open.isVisible(), true);
  await page.getByRole("button", { name: "完整管理界面" }).click();
  await page.setViewportSize({ width: 1200, height: 820 });
  await page.locator(".setting-icon-container .icon-setting").click();
  await page.locator(".setting-dialog-sidebar-item .icon-detail").click();
  await checkRepository(page.locator(".setting-dialog-container"));
  await page.getByRole("button", { name: "开源许可与隐私政策" }).click();
  await checkRepository(modal);
  await page.evaluate(() => window.shelfBack());
  await modal.waitFor({ state: "detached" });
  await page.locator(".setting-dialog-container").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS", count, "offline documents, full text, mobile width and back navigation");
} finally {
  await browser.close();
}

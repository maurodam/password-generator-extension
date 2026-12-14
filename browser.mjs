import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const path = resolve("extension");
const context = await chromium.launchPersistentContext("", {
  executablePath: process.env.BROWSER_PATH || "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  headless: true,
  args: ["--disable-extensions-except=" + path, "--load-extension=" + path, "--lang=" + (process.env.TEST_LANG || "it")],
});
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker", {timeout: 8000});
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  // macOS may ignore --lang. Override only the test page when explicitly requested.
  if (process.env.TEST_LANG) {
    const lang = process.env.TEST_LANG;
    assert.ok(["en", "it"].includes(lang));
    const catalog = JSON.parse(readFileSync(resolve(path, "_locales", lang, "messages.json"), "utf8"));
    await page.addInitScript(({lang, catalog}) => {
      chrome.i18n.getUILanguage = () => lang;
      chrome.i18n.getMessage = key => catalog[key].message;
    }, {lang, catalog});
  }
  await page.goto(new URL("popup.html",worker.url()).href);
  const field = page.locator("#password");
  const read = () => field.textContent();
  await page.waitForSelector("main:not([inert])");
  const mode = value => page.click('label:has([value="' + value + '"]) span');
  const capture = async name => {
    const body = page.locator("body");
    assert.ok((await body.boundingBox()).height <= 600);
    assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth));
    if (process.env.PREVIEW_DIR) await body.screenshot({path:resolve(process.env.PREVIEW_DIR,name+".png")});
  };
  assert.equal((await read()).length,16);
  await capture("light");
  const language = await page.locator("html").getAttribute("lang");
  if (process.env.TEST_LANG) assert.equal(language, process.env.TEST_LANG);
  assert.equal(await page.textContent("h1"), language === "it" ? "Generatore di password" : "Password generator");
  const initial = await read();
  await page.fill("#amount","1");
  await page.locator("#amount").blur();
  assert.equal(await read(), initial);
  await page.keyboard.press("Alt+r");
  assert.notEqual(await read(), initial);
  await page.emulateMedia({colorScheme:"dark"});
  await page.click("summary");
  await capture("dark");
  await page.check("#exclude");
  await page.fill("#symbols","@");
  await page.fill("#amount","128");
  assert.equal((await read()).length,128);
  assert.match(await read(),/@/);
  assert.doesNotMatch(await read(),/[0O1lI]/);
  await capture("long");
  await page.fill("#symbols","a");
  assert.ok(await page.isDisabled("#copy"));
  for (const id of ["special","uppercase","lowercase","digits"]) await page.uncheck("#"+id);
  assert.equal(await read(),"");
  await page.check("#digits");
  await page.click("#minus");
  assert.equal((await read()).length,127);
  await mode("apple");
  assert.match(await read(),/^\w{6}-\w{6}-\w{6}$/);
  await mode("pin");
  await page.fill("#amount","4");
  assert.match(await read(),/^\d{4}$/);
  assert.equal(await page.textContent("#bits"),"13 bit");
  await mode("phrase");
  await page.check("#caps");
  await page.check("#number");
  await page.selectOption("#separator","_");
  await page.selectOption("#language","en");
  await page.keyboard.press("Alt+r");
  const phrase = await read();
  assert.match(phrase,/^([A-Z][a-z]+_){6}\d{2}$/);
  await capture("phrase");
  await page.click("#visibility");
  assert.doesNotMatch(await read(),/[A-Za-z]/);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw Error("denied"); };
  });
  await page.click("#copy");
  assert.ok(await page.textContent("#status"));
  await page.evaluate(() => {
    navigator.clipboard.writeText = async text => { window.copied = text; };
  });
  await page.click("#copy");
  assert.equal(await page.evaluate(() => window.copied),phrase);
  assert.equal(await page.textContent("#status"),"");
  const saved = await page.evaluate(() => chrome.storage.local.get(null));
  assert.ok(!JSON.stringify(saved).includes(phrase));
  await page.reload();
  await page.waitForSelector("main:not([inert])");
  assert.ok(await page.isChecked('[value="phrase"]'));
  assert.ok(await page.isChecked("#caps"));
  assert.match(await read(),/^•+$/);
  await page.click("#visibility");
  assert.notEqual(await read(),phrase);
  await mode("custom");
  assert.equal((await read()).length,127);
  assert.deepEqual(errors,[]);
  console.log("Popup checks passed");
} finally {
  await context.close();
}

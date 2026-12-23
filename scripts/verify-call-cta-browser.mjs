import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:3000";
for (let attempt = 0; attempt < 30; attempt++) {
  try {
    const response = await fetch(origin + "/register", { signal: AbortSignal.timeout(1500) });
    if (response.ok) break;
  } catch {}
  if (attempt === 29) throw new Error("Local Next server did not start");
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
try {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await desktop.newPage();
  const register = await page.goto(origin + "/register?course=boutique-master-commando-training", {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  assert.equal(register?.status(), 200, "registration page renders");
  await page.getByRole("button", { name: "Call us" }).click();
  const desktopPrompt = page.getByRole("region", { name: "Admission help by phone" });
  assert.equal(await desktopPrompt.getByRole("link", { name: /Call now/ }).getAttribute("href"), "tel:+919031105666");
  await desktopPrompt.getByRole("button", { name: "Close call prompt" }).click();
  assert.equal(await desktopPrompt.isVisible(), false, "prompt can be dismissed");

  const course = await page.goto(origin + "/call-cta-test", {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  assert.equal(course?.status(), 200, "course CTA fixture renders");
  const courseActions = page.locator(".course-detail__enroll-actions").first().locator("a");
  assert.match((await courseActions.nth(1).textContent()) || "", /Fill online admission form/);
  assert.equal(await courseActions.nth(2).getAttribute("href"), "tel:+919031105666", "call link follows admission form link");
  await desktop.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mobilePage = await mobile.newPage();
  const mobileRegister = await mobilePage.goto(origin + "/register", {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  assert.equal(mobileRegister?.status(), 200, "mobile registration page renders");
  const mobilePrompt = mobilePage.getByRole("region", { name: "Admission help by phone" });
  await mobilePrompt.waitFor({ state: "visible", timeout: 14000 });
  assert.equal(await mobilePrompt.getByRole("link", { name: /Call now/ }).getAttribute("href"), "tel:+919031105666");
  const promptBox = await mobilePrompt.boundingBox();
  const barBox = await mobilePage.locator(".mobile-contact-bar").boundingBox();
  assert.ok(promptBox && barBox && promptBox.y + promptBox.height <= barBox.y + 2, "prompt stays above the mobile contact bar");
  await mobile.close();
} finally {
  await browser.close();
}
console.log("CALL_CTA_BROWSER_PASS");

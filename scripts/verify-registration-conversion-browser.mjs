import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:3000";
const saved = { ok: true, recordedAt: "2026-12-18T00:00:00.000Z" };
const cases = [
  { name: "saved course lead", path: "/register?course=boutique-master-commando-training", status: 200, body: saved, expected: 1 },
  { name: "failed course lead", path: "/register?course=boutique-master-commando-training", status: 500, body: { error: "Save failed" }, expected: 0 },
  { name: "spam acknowledgement", path: "/register?course=boutique-master-commando-training", status: 200, body: { ok: true }, expected: 0 },
  { name: "different course", path: "/register?course=other-course", status: 200, body: saved, expected: 0 },
];

for (let attempt = 0; attempt < 30; attempt++) {
  try {
    const response = await fetch(origin + "/register", { signal: AbortSignal.timeout(1500) });
    if (response.ok) break;
  } catch {}
  if (attempt === 29) throw new Error("Local Next server did not start");
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
const results = [];
try {
  for (const scenario of cases) {
    const context = await browser.newContext();
    const page = await context.newPage();
    let intercepted = 0;
    await page.route("https://www.googletagmanager.com/**", (route) => route.abort());
    await page.route("https://connect.facebook.net/**", (route) => route.abort());
    await page.route("**/api/registrations", (route) => {
      intercepted++;
      return route.fulfill({
        status: scenario.status,
        contentType: "application/json",
        body: JSON.stringify(scenario.body),
      });
    });
    const pageResponse = await page.goto(origin + scenario.path, {
      waitUntil: "networkidle", timeout: 30000,
    });
    assert.equal(pageResponse?.status(), 200, scenario.name);
    await page.evaluate(() => {
      window.localStorage.setItem("sc_analytics_consent", "granted");
      window.localStorage.removeItem("sc_analytics_opt_out");
      window.__gtagEvents = [];
      window.gtag = (...args) => window.__gtagEvents.push(args);
    });
    await page.locator("#reg-name").fill("TEST USER");
    await page.locator("#reg-phone").fill("9876543210");
    await page.locator('button[type="submit"]').click();
    if (scenario.status === 200) await page.getByRole("status").waitFor();
    else await page.getByRole("alert").waitFor();
    const calls = await page.evaluate(() => window.__gtagEvents);
    assert.equal(intercepted, 1, scenario.name);
    assert.equal(calls.length, scenario.expected, scenario.name);
    if (scenario.expected) {
      assert.deepEqual(calls[0], ["event", "ads_conversion_Submit_lead_form_1", {}]);
    }
    results.push({ scenario: scenario.name, submissionStatus: scenario.status, googleEvents: calls.length });
    await context.close();
  }
} finally {
  await browser.close();
}
console.log("REGISTRATION_CONVERSION_BROWSER_PASS", JSON.stringify(results));

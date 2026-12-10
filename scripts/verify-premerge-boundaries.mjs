import { setTimeout as sleep } from "node:timers/promises";

const base = "https://shreyacreation.com";
const agent = "ShreyaCreation-PremergeSafety/1.0";
async function probe(path, init = {}) {
  let response;
  for (let attempt = 0; attempt < 2; attempt++) {
    response = await fetch(base + path, {
      ...init,
      redirect: "manual",
      headers: { "User-Agent": agent, Accept: "text/html", ...(init.headers || {}) },
      signal: AbortSignal.timeout(30000),
    });
    if (response.status < 500) break;
    await sleep(2500);
  }
  return response;
}
function gate(status) {
  return [301, 302, 303, 307, 308, 401, 403].includes(status);
}
const results = [];
const register = await probe("/register");
const registerHtml = await register.text();
if (register.status !== 200 ||
    !registerHtml.includes('data-form-version="student-seven-fields-2027"') ||
    registerHtml.includes('id="reg-course"') ||
    registerHtml.includes('id="reg-address"')) {
  throw new Error("Live seven-field register form failed: HTTP " + register.status);
}
results.push({ path: "/register", status: register.status,
  cacheControl: register.headers.get("cache-control") });
await sleep(500);
const admin = await probe("/admin/employer-staff-requests");
if (!gate(admin.status)) throw new Error("Live admin page gate failed: HTTP " + admin.status);
results.push({ path: "/admin/employer-staff-requests", status: admin.status });
await sleep(500);
const revalidate = await probe("/api/admin/revalidate", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
});
if (!gate(revalidate.status)) throw new Error("Anonymous revalidation was not rejected: HTTP " + revalidate.status);
results.push({ path: "/api/admin/revalidate", status: revalidate.status });
await sleep(500);
const invalidForm = await probe("/api/registrations", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
});
if (invalidForm.status < 400 || invalidForm.status >= 500) {
  throw new Error("Invalid registration payload was not rejected safely: HTTP " + invalidForm.status);
}
results.push({ path: "/api/registrations", status: invalidForm.status });
console.log(JSON.stringify({ result: "verified", results }));

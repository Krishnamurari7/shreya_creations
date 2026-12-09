const site = "https://shreyacreation.com";
const paths = [
  "/",
  "/register",
  "/courses/sleeveless-blouse-course",
  "/pages/boutique-special-offer-2027",
  "/portfolio/our-owner-at-work",
  "/blog/best-boutique-in-patna-bihar",
];
for (const path of paths) {
  const attempts = [];
  for (let i = 0; i < 3; i++) {
    try {
      const response = await fetch(site + path, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; ShreyaCreationVerification/1.0)" },
        signal: AbortSignal.timeout(20000),
      });
      const body = await response.text();
      attempts.push({
        status: response.status,
        cfRay: response.headers.get("cf-ray"),
        contentType: response.headers.get("content-type"),
        bytes: Buffer.byteLength(body),
        marker: path === "/register" ? body.includes('data-form-version="student-seven-fields-2027"') : undefined,
        excerpt: response.status >= 500 ? body.replace(/\s+/g, " ").slice(0, 260) : undefined,
      });
      if (response.ok) break;
    } catch (error) {
      attempts.push({ error: String(error) });
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  console.log(JSON.stringify({ path, attempts }));
}

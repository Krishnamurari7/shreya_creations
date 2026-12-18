export const BOUTIQUE_COURSE_SLUG = "boutique-master-commando-training";
export const BOUTIQUE_LEAD_EVENT = "ads_conversion_Submit_lead_form_1";

/** The API returns recordedAt only after the Supabase insert succeeds. */
export function isSavedStudentRegistration(result, honeypot = "") {
  return typeof result?.recordedAt === "string" &&
    result.recordedAt.trim().length > 0 &&
    !String(honeypot || "").trim();
}

/** Send the requested Google event for one real lead from the specified URL. */
export function trackBoutiqueCourseLeadConversion({
  result, honeypot = "", consent, location, gtag,
}) {
  if (!isSavedStudentRegistration(result, honeypot) || !consent ||
      location?.pathname !== "/register" || typeof gtag !== "function") return false;
  if (new URLSearchParams(location.search || "").get("course") !== BOUTIQUE_COURSE_SLUG) return false;
  gtag("event", BOUTIQUE_LEAD_EVENT, {});
  return true;
}

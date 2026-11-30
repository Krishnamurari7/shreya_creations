export const OFFER_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function publishedCourseOffers(coursesPage = {}) {
  return (Array.isArray(coursesPage.offers) ? coursesPage.offers : []).filter(
    (offer) => offer?.status === "published" && OFFER_SLUG_PATTERN.test(offer.slug || "")
  );
}

export function courseOfferBySlug(coursesPage, slug) {
  return publishedCourseOffers(coursesPage).find((offer) => offer.slug === slug) || null;
}

export function activeCourseOffer(coursesPage) {
  return courseOfferBySlug(coursesPage, coursesPage?.heroOfferSlug);
}

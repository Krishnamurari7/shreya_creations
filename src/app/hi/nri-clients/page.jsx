export { default } from "../../nri-clients/page";
import { getSiteSettingsForPages } from "@/lib/data";
import { buildNriPageMetadata } from "@/lib/nri-seo";

export async function generateMetadata() {
  const site = await getSiteSettingsForPages("nri");
  return buildNriPageMetadata(site.pages?.nri || {}, "hi");
}

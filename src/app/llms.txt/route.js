import { getSiteChromeSettings, getCourses, getProducts, getLookbookPosts } from "@/lib/data";
import { buildLlmsTxt, LLMS_TXT_HEADERS } from "@/lib/llms";

export const revalidate = 3600;

export async function GET() {
  const [site, courses, products, posts] = await Promise.all([
    getSiteChromeSettings(),
    getCourses(),
    getProducts(),
    getLookbookPosts(),
  ]);

  const body = buildLlmsTxt(site, { courses, products, posts });

  return new Response(body, { headers: LLMS_TXT_HEADERS });
}

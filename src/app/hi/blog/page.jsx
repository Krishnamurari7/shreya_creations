import BlogPage from "../../blog/page";

export default function HindiBlogPage(props) {
  return <BlogPage {...props} locale="hi" />;
}
import { buildHiPageMetadata } from "@/lib/hi-seo";

export const metadata = buildHiPageMetadata("blog");

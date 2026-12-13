import RegisterPage from "../../register/page";
import { buildHiPageMetadata } from "@/lib/hi-seo";

export const metadata = buildHiPageMetadata("register");

export default function HindiRegisterPage() {
  return <RegisterPage locale="hi" />;
}

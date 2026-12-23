"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { formatPhoneDisplay, telHref } from "@/lib/site-config";

const SEEN_KEY = "shreya-call-prompt-seen";

function rememberPrompt() {
  try {
    window.sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Calling must still work when storage is unavailable.
  }
}

export default function CallPrompt({ phone }) {
  const pathname = usePathname() || "";
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const href = telHref(phone);
  const hidden = /^\/(?:hi\/)?admin(?:\/|$)/.test(pathname);

  useEffect(() => {
    if (hidden || !href) return;
    try {
      if (window.sessionStorage.getItem(SEEN_KEY) === "1") return;
    } catch {
      // A short prompt is still safe without session storage.
    }

    const timer = window.setTimeout(() => {
      setOpen(true);
      rememberPrompt();
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [hidden, href]);

  if (hidden || !href) return null;

  const hi = lang === "hi";
  const number = formatPhoneDisplay(phone);

  return (
    <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-[46] max-w-[calc(100vw-2rem)] md:bottom-5">
      <div
        id="site-call-prompt"
        hidden={!open}
        role="region"
        aria-label={hi ? "फोन पर एडमिशन सहायता" : "Admission help by phone"}
        className="mb-3 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-[#eac3aa] bg-[#fffaf5] p-4 text-[#35251d] shadow-2xl dark:border-[#80533d] dark:bg-[#2e2423] dark:text-[#fff1e6]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold">{hi ? "एडमिशन के बारे में पूछें" : "Questions about admission?"}</p>
            <p className="mt-1 text-xs leading-5 text-[#705448] dark:text-[#e1cabc]">
              {hi ? "हमारी टीम से सीधे फोन पर बात करें।" : "Speak directly with our team."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={hi ? "कॉल संदेश बंद करें" : "Close call prompt"}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-lg leading-none text-[#705448] hover:bg-[#f5e7dd] dark:text-[#e1cabc] dark:hover:bg-white/10"
          >
            ×
          </button>
        </div>
        <a
          href={href}
          onClick={() => {
            rememberPrompt();
            setOpen(false);
          }}
          data-track-cta="site_call_prompt"
          className="mt-4 flex min-h-11 items-center justify-center rounded-full bg-[#a33d04] px-4 text-sm font-bold text-white transition hover:bg-[#8a3203] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a33d04]"
        >
          {hi ? "अभी कॉल करें" : "Call now"} · {number}
        </a>
      </div>
      <button
        type="button"
        onClick={() => {
          rememberPrompt();
          setOpen((value) => !value);
        }}
        aria-expanded={open}
        aria-controls="site-call-prompt"
        className="hidden min-h-11 items-center gap-2 rounded-full border border-[#a33d04] bg-[#fffaf5] px-4 text-sm font-bold text-[#8a3203] shadow-lg transition hover:bg-[#fff0e3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a33d04] dark:bg-[#2e2423] dark:text-[#ffd9bd] md:inline-flex"
      >
        <span aria-hidden="true">☎</span>
        {hi ? "कॉल करें" : "Call us"}
      </button>
    </div>
  );
}

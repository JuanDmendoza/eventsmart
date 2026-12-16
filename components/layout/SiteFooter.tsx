"use client";

import { useT } from "@/components/i18n/I18nProvider";
import LanguageSwitcher from "@/components/i18n/LanguageSwitcher";
import Link from "@/components/i18n/Link";

export default function SiteFooter({ className = "" }: { className?: string }) {
  const t = useT();
  return (
    <footer className={`border-t border-slate-200 bg-white ${className}`}>
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-7 py-6">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex size-[26px] items-center justify-center rounded-md bg-linear-to-br from-brand to-brand-dark text-white shadow-[0_2px_6px_rgba(37,99,235,0.3)]"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="M3 10h18" />
              </svg>
            </span>
            <span className="text-base font-extrabold tracking-[-0.02em]">
              <span className="text-ink">Event</span>
              <span className="text-brand">Smart</span>
            </span>
          </span>
          <span className="text-[11.5px] text-muted">{t.footer.rights}</span>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <nav aria-label={t.footer.legal} className="flex items-center gap-6 text-[11.5px] font-semibold text-ink">
            <Link href="/terminos" className="hover:text-brand">
              {t.footer.terms}
            </Link>
            <Link href="/privacidad" className="hover:text-brand">
              {t.footer.privacy}
            </Link>
            <Link href="/soporte" className="hover:text-brand">
              {t.footer.support}
            </Link>
          </nav>
          <LanguageSwitcher />
        </div>
      </div>
    </footer>
  );
}

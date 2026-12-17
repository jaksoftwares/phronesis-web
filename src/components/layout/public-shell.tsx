import NextLink from 'next/link';
import type { ReactNode } from 'react';
import type { NavItem } from '@/lib/navigation';
import { PublicHeader } from './public-header';
import { SkipLink } from './skip-link';

export function PublicFooter({ links }: { links: readonly NavItem[] }) {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-ink text-parchment mt-auto">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[2fr_3fr]">
        <div className="flex flex-col gap-4">
          <span className="font-display text-h3 font-bold tracking-[0.12em]">PHRONESIS</span>
          <p className="text-body-s text-parchment/80 max-w-sm">
            An online homeschool for Kenyan learners in Grades 7 to 12. Christ-centred education in
            knowledge, wisdom and character.
          </p>
          <div className="gold-rule" aria-hidden="true" />
        </div>
        {links.length > 0 ? (
          <nav aria-label="Footer">
            <ul className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
              {links.map((link) => (
                <li key={link.href}>
                  <NextLink
                    href={link.href}
                    className="text-body-s text-parchment/85 inline-flex min-h-11 items-center rounded-sm hover:text-white hover:underline"
                  >
                    {link.label}
                  </NextLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
      <div className="border-t border-white/10">
        <p className="text-caption text-parchment/70 mx-auto max-w-[1200px] px-4 py-5 sm:px-6">
          © {year} Phronesis Homeschool, Kenya
        </p>
      </div>
    </footer>
  );
}

/** Public, server-rendered pages: light theme only (brand §3.5). */
export function PublicShell({
  nav,
  menu,
  footerLinks,
  headerActions,
  menuActions,
  children,
}: {
  nav: readonly NavItem[];
  menu?: readonly NavItem[];
  footerLinks: readonly NavItem[];
  headerActions?: ReactNode;
  menuActions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bg-parchment flex min-h-dvh flex-col">
      <SkipLink />
      <PublicHeader items={nav} menu={menu} actions={headerActions} menuActions={menuActions} />
      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <PublicFooter links={footerLinks} />
    </div>
  );
}

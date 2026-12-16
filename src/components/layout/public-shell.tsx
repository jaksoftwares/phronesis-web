'use client';

import { Menu as MenuIcon } from 'lucide-react';
import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { Dialog, DialogTrigger, DrawerContent } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/button';
import { isActive, type NavItem } from '@/lib/navigation';
import { cn } from '@/lib/utils';

/** Skip link: the first focusable element on every page. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="bg-crimson text-on-crimson sr-only z-[60] rounded-md px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      Skip to main content
    </a>
  );
}

export function PublicHeader({
  items,
  menu = items,
  actions,
  menuActions,
}: {
  items: readonly NavItem[];
  /** Every link, for the phone and tablet menu, when the header shows only some. */
  menu?: readonly NavItem[];
  actions?: ReactNode;
  /** Shown under the links in the phone menu, for actions the narrow header has no room for. */
  menuActions?: ReactNode;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="border-line bg-paper/95 supports-[backdrop-filter]:bg-paper/85 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-20 max-w-[1200px] items-center justify-between gap-2 px-4 sm:gap-6 sm:px-6">
        <Logo size="sm" href="/" />
        {items.length > 0 ? (
          <nav aria-label="Main" className="hidden xl:block">
            <ul className="flex items-center gap-1">
              {items.map((item) => (
                <li key={item.href}>
                  <NextLink
                    href={item.href}
                    aria-current={isActive(item.href, pathname) ? 'page' : undefined}
                    className={cn(
                      'text-ink-2 hover:text-crimson inline-flex min-h-11 items-center rounded-md px-3 font-semibold',
                      'aria-[current=page]:text-crimson'
                    )}
                  >
                    {item.label}
                  </NextLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <div className="flex items-center gap-2">
          {actions}
          {items.length > 0 ? (
            <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
              <DialogTrigger asChild>
                <IconButton
                  label="Open menu"
                  icon={<MenuIcon />}
                  variant="neutral"
                  className="xl:hidden"
                />
              </DialogTrigger>
              <DrawerContent title="Menu">
                <nav aria-label="Main">
                  <ul className="flex flex-col">
                    {menu.map((item) => (
                      <li key={item.href}>
                        <NextLink
                          href={item.href}
                          onClick={() => setMenuOpen(false)}
                          aria-current={isActive(item.href, pathname) ? 'page' : undefined}
                          className="text-body-l text-ink hover:bg-parchment-2 aria-[current=page]:text-crimson flex min-h-12 items-center rounded-md px-3 font-semibold"
                        >
                          {item.label}
                        </NextLink>
                      </li>
                    ))}
                  </ul>
                </nav>
                {menuActions ? (
                  <div className="border-line mt-4 border-t pt-5">{menuActions}</div>
                ) : null}
              </DrawerContent>
            </Dialog>
          ) : null}
        </div>
      </div>
    </header>
  );
}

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

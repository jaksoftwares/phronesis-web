'use client';

import { clsx } from 'clsx';
import { Menu as MenuIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { buttonVariants } from '@/components/ui/button-variants';
import { isActive, type NavItem } from '@/lib/navigation';
import { useReturnedFocus } from '@/lib/use-returned-focus';

const loadMenu = () => import('./public-menu');
const PublicMenu = dynamic(() => loadMenu().then((m) => m.PublicMenu));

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
  const menuButton = useReturnedFocus(menuOpen);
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
                    className={clsx(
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
            <div className="xl:hidden">
              <button
                ref={menuButton}
                type="button"
                aria-label="Open menu"
                title="Open menu"
                className={buttonVariants({ variant: 'neutral', size: 'icon' })}
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
                // Starts loading the menu as soon as it is touched or reached.
                onPointerDown={() => void loadMenu()}
                onFocus={() => void loadMenu()}
                onClick={() => setMenuOpen(true)}
              >
                <MenuIcon aria-hidden="true" />
              </button>
              {menuOpen ? (
                <PublicMenu items={menu} actions={menuActions} onClose={() => setMenuOpen(false)} />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

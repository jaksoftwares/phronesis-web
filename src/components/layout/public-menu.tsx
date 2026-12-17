'use client';

import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Dialog, DrawerContent } from '@/components/ui/dialog';
import { isActive, type NavItem } from '@/lib/navigation';

/** The phone and tablet menu of the public site. Loaded when first opened, to keep public pages light. */
export function PublicMenu({
  items,
  actions,
  onClose,
}: {
  items: readonly NavItem[];
  actions?: ReactNode;
  onClose: () => void;
}) {
  const pathname = usePathname();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent title="Menu">
        <nav aria-label="Main">
          <ul className="flex flex-col">
            {items.map((item) => (
              <li key={item.href}>
                <NextLink
                  href={item.href}
                  onClick={onClose}
                  aria-current={isActive(item.href, pathname) ? 'page' : undefined}
                  className="text-body-l text-ink hover:bg-parchment-2 aria-[current=page]:text-crimson flex min-h-12 items-center rounded-md px-3 font-semibold"
                >
                  {item.label}
                </NextLink>
              </li>
            ))}
          </ul>
        </nav>
        {actions ? <div className="border-line mt-4 border-t pt-5">{actions}</div> : null}
      </DrawerContent>
    </Dialog>
  );
}

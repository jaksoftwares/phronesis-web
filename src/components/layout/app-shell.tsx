'use client';

import { LogOut, Menu as MenuIcon, Moon, Sun, UserRound } from 'lucide-react';
import NextLink from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { Avatar } from '@/components/ui/display';
import { Dialog, DialogTrigger, DrawerContent } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/button';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu';
import { isActive, visibleSections, type NavSection } from '@/lib/navigation';
import { useSession } from '@/lib/session/session-provider';
import { themeStore, type Theme } from '@/lib/theme/theme-store';
import { cn } from '@/lib/utils';
import { SkipLink } from './public-shell';

/** Applies the stored theme to <html> while a signed-in surface is mounted; public pages stay light. */
function useTheme(): [Theme, (theme: Theme) => void] {
  const theme = useSyncExternalStore(themeStore.subscribe, themeStore.get, themeStore.getServer);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);
  return [theme, themeStore.set];
}

function SidebarNav({ sections, onNavigate }: { sections: NavSection[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections" className="flex flex-col gap-6">
      {sections.map((section, index) => (
        <div key={section.title ?? index} className="flex flex-col gap-1">
          {section.title ? <p className="eyebrow px-3 pb-1">{section.title}</p> : null}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = isActive(item.href, pathname, item.exact);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <NextLink
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'text-ink-2 hover:bg-parchment-2 hover:text-ink flex min-h-11 items-center gap-3 rounded-md px-3 font-semibold',
                      active &&
                        'bg-crimson-soft text-crimson-deep hover:bg-crimson-soft hover:text-crimson-deep'
                    )}
                  >
                    {Icon ? (
                      <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    ) : null}
                    {item.label}
                  </NextLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export interface AppShellProps {
  /** Shown under the logo, e.g. "Learning", "Family", "Teaching", "Staff Console". */
  surfaceLabel: string;
  sections: readonly NavSection[];
  /** Released modules (from useEnabledFeatures() in the surface layout); items for other modules are hidden. */
  enabledFeatures: ReadonlySet<string>;
  /** Where the account menu's "Account settings" goes. */
  accountHref?: string;
  onSignOut?: () => void;
  /** Top-bar links before the theme switch, e.g. "Get help" and the notification bell. */
  tools?: ReactNode;
  children: ReactNode;
}

/**
 * Signed-in shell: 264 px sidebar on desktop, drawer on mobile, top bar with theme and account menu.
 * Navigation is built from released features and the person's permissions, so the same shell serves
 * the Learner, Family, Teacher and Staff Console surfaces.
 */
export function AppShell({
  surfaceLabel,
  sections,
  enabledFeatures,
  accountHref = '/account',
  onSignOut,
  tools,
  children,
}: AppShellProps) {
  const { session } = useSession();
  const visible = visibleSections(sections, enabledFeatures, session);
  const [theme, setTheme] = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const router = useRouter();

  const brand = (
    <div className="flex flex-col gap-2">
      <Logo size="sm" href={accountHref} />
      <p className="text-caption text-ink-3 font-semibold tracking-wide uppercase">
        {surfaceLabel}
      </p>
    </div>
  );

  return (
    <div className="bg-parchment min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <SkipLink />
      <aside className="border-line bg-paper hidden border-r lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-8 lg:overflow-y-auto lg:p-5">
        {brand}
        <SidebarNav sections={visible} />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="border-line bg-paper/95 sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
              <DialogTrigger asChild>
                <IconButton label="Open navigation" icon={<MenuIcon />} variant="neutral" />
              </DialogTrigger>
              <DrawerContent title={surfaceLabel} side="left">
                <SidebarNav sections={visible} onNavigate={() => setDrawerOpen(false)} />
              </DrawerContent>
            </Dialog>
            <Logo size="sm" showWordmark={false} />
          </div>
          <span className="hidden lg:block" />
          <div className="flex items-center gap-1">
            <IconButton
              label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
              icon={theme === 'dark' ? <Sun /> : <Moon />}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            />
            {session ? tools : null}
            {session ? (
              <Menu>
                <MenuTrigger asChild>
                  <button type="button" className="rounded-full">
                    {/* Initials are decorative here; the button's name comes from the hidden text (WCAG 2.5.3). */}
                    <span aria-hidden="true">
                      <Avatar name={session.user.displayName} size="sm" />
                    </span>
                    <span className="sr-only">Account menu for {session.user.displayName}</span>
                  </button>
                </MenuTrigger>
                <MenuContent>
                  <MenuLabel>
                    <span className="text-ink block font-semibold">{session.user.displayName}</span>
                    <span className="block truncate">{session.user.email}</span>
                  </MenuLabel>
                  <MenuSeparator />
                  <MenuItem
                    icon={<UserRound aria-hidden="true" />}
                    onSelect={() => router.push(accountHref)}
                  >
                    Account settings
                  </MenuItem>
                  {onSignOut ? (
                    <MenuItem icon={<LogOut aria-hidden="true" />} onSelect={onSignOut}>
                      Sign out
                    </MenuItem>
                  ) : null}
                </MenuContent>
              </Menu>
            ) : null}
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

/** Page heading for signed-in surfaces: title, optional description, breadcrumbs above and actions to the right. */
export function PageHeader({
  title,
  description,
  breadcrumbs,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  breadcrumbs?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3">
      {breadcrumbs}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-h1 text-ink font-semibold">{title}</h1>
          {description ? <p className="text-body text-ink-2 max-w-2xl">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>
    </div>
  );
}

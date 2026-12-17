'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Spinner } from '@/components/ui/spinner';
import { NoPermission } from '@/components/ui/states';
import { Toaster } from '@/components/ui/toast';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { GetHelpLink } from '@/features/support/get-help-link';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import type { NavSection } from '@/lib/navigation';
import type { Surface } from '@/lib/session/permissions';
import { OnboardingGate } from '@/features/people/onboarding-gate';
import { AgreementsGate } from './agreements-gate';
import { SurfaceGuard, useSession, useSessionActions } from '@/lib/session/session-provider';

function FullPageStatus({ label }: { label: string }) {
  return (
    <div
      className="bg-parchment flex min-h-dvh items-center justify-center"
      role="status"
      aria-live="polite"
    >
      <Spinner />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/**
 * Signed out: send the person to sign in, and bring them back here afterwards. After an explicit
 * sign-out no return path is kept: the next person on this device starts from their own landing page.
 */
function RedirectToSignIn() {
  const router = useRouter();
  const pathname = usePathname();
  const state = useSession();
  const signedOut = state.status === 'anonymous' && state.signedOut === true;
  useEffect(() => {
    router.replace(signedOut ? '/login' : `/login?next=${encodeURIComponent(pathname)}`);
  }, [router, pathname, signedOut]);
  return <FullPageStatus label="Taking you to sign in" />;
}

/** Updated terms come before anything else, then any missing onboarding details (both from /auth/me). */
function AgreementsOrContent({ children }: { children: ReactNode }) {
  const { session } = useSession();
  if (session && session.pendingAgreements.length > 0) {
    return <AgreementsGate pending={session.pendingAgreements} />;
  }
  if (session && session.profilesToComplete.length > 0) {
    return <OnboardingGate needed={session.profilesToComplete} />;
  }
  return children;
}

/**
 * Layout for a signed-in surface: restores the session, sends signed-out visitors to sign in, shows the
 * no-access state to people without the surface, and otherwise renders the app shell.
 */
export function SignedInSurface({
  surface,
  surfaceLabel,
  sections,
  children,
}: {
  surface: Surface;
  surfaceLabel: string;
  sections: readonly NavSection[];
  children: ReactNode;
}) {
  const enabledFeatures = useEnabledFeatures();
  const { signOut } = useSessionActions();

  const shell = (content: ReactNode) => (
    <AppShell
      surfaceLabel={surfaceLabel}
      sections={sections}
      enabledFeatures={enabledFeatures}
      // The guard below sees the signed-out state and takes the person to sign in.
      onSignOut={() => void signOut()}
      tools={
        <>
          {enabledFeatures.has('support') ? <GetHelpLink /> : null}
          {enabledFeatures.has('messaging') ? <NotificationBell /> : null}
        </>
      }
    >
      {content}
    </AppShell>
  );

  return (
    <>
      <SurfaceGuard
        surface={surface}
        loading={<FullPageStatus label="Loading your account" />}
        signIn={<RedirectToSignIn />}
        denied={shell(<NoPermission />)}
      >
        <AgreementsOrContent>{shell(children)}</AgreementsOrContent>
      </SurfaceGuard>
      <Toaster />
    </>
  );
}

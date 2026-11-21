'use client';

import { PageHeader } from '@/components/layout/app-shell';
import { Badge, Card, CardBody } from '@/components/ui/display';
import { useSession } from '@/lib/session/session-provider';
import { ChangePasswordCard } from './change-password-card';
import { TwoStepCard } from './two-step-card';

/** Names for role keys from /auth/me, as the Staff Console and permission matrix show them. */
const ROLE_NAMES: Record<string, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  finance_admin: 'Finance Admin',
  academic_reviewer: 'Academic Reviewer',
  content_manager: 'Content Manager',
  support_agent: 'Support Agent',
  safeguarding_lead: 'Safeguarding Lead',
  teacher: 'Teacher',
  learner: 'Learner',
  guardian: 'Guardian',
};

export function roleName(key: string): string {
  return ROLE_NAMES[key] ?? key;
}

/** The signed-in person's details as Phronesis holds them. */
export function AccountOverview() {
  const { session } = useSession();
  if (!session) return null;

  return (
    <>
      <PageHeader
        title="Your account"
        description="The details Phronesis holds for your sign-in."
      />
      <Card className="max-w-2xl">
        <CardBody>
          <dl className="grid gap-5 sm:grid-cols-[10rem_1fr]">
            <dt className="text-body-s text-ink-3 font-semibold">Name</dt>
            <dd className="text-body text-ink">{session.user.displayName}</dd>
            <dt className="text-body-s text-ink-3 font-semibold">Email address</dt>
            <dd className="text-body text-ink break-all">{session.user.email}</dd>
            <dt className="text-body-s text-ink-3 font-semibold">Roles</dt>
            <dd>
              {session.roles.length > 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {session.roles.map((role) => (
                    <li key={role}>
                      <Badge>{roleName(role)}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-body text-ink-2">No roles yet</span>
              )}
            </dd>
          </dl>
        </CardBody>
      </Card>
      <div className="mt-6">
        <ChangePasswordCard />
      </div>
      <div className="mt-6">
        <TwoStepCard />
      </div>
    </>
  );
}

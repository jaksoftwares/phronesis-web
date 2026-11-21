'use client';

import { PageHeader } from '@/components/layout/app-shell';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui/display';
import { useSession } from '@/lib/session/session-provider';
import { EmailCard, NameField } from './profile-cards';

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

/** The signed-in person's profile: name, email address and roles. */
export function AccountOverview() {
  const { session } = useSession();
  if (!session) return null;

  return (
    <>
      <PageHeader title="Your account" description="Your name, email address and roles." />
      <div className="flex flex-col gap-6">
        <Card className="max-w-2xl">
          <CardHeader title="Profile" />
          <CardBody>
            <dl className="grid gap-5 sm:grid-cols-[10rem_1fr]">
              <dt className="text-body-s text-ink-3 font-semibold">Name</dt>
              <dd>
                <NameField name={session.user.displayName} />
              </dd>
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
        <EmailCard email={session.user.email} />
      </div>
    </>
  );
}

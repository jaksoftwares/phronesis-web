'use client';

import { PageHeader } from '@/components/layout/app-shell';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui/display';
import { GuardianDetailsCard, LearnerDetailsCard } from '@/features/people/details-cards';
import { RestrictionsNotice } from '@/features/safeguarding/my-safety';
import { roleName } from '@/lib/roles';
import { useSession } from '@/lib/session/session-provider';
import { EmailCard, NameField } from './profile-cards';

/** The signed-in person's profile: name, email address and roles. */
export function AccountOverview() {
  const { session } = useSession();
  if (!session) return null;

  return (
    <>
      <PageHeader title="Your account" description="Your name, email address, roles and details." />
      <div className="flex flex-col gap-6">
        <RestrictionsNotice />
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
        {session.roles.includes('learner') ? <LearnerDetailsCard /> : null}
        {session.roles.includes('guardian') ? <GuardianDetailsCard /> : null}
      </div>
    </>
  );
}

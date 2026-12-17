import { TextLink } from '@/components/ui/link';
import { legalHref } from '@/features/legal/documents';
import { Band, GetStarted, PAGE, PageIntro, Steps } from './parts';
import type { SiteFacts } from './site-facts';

/** What live classes are and how booking works, as the platform's booking rules apply them (O-05). */
export function LiveClasses({ facts }: { facts: SiteFacts }) {
  return (
    <div className={PAGE}>
      <PageIntro title="Live classes">
        Learn with a teacher, live online over Google Meet. We check every teacher before they
        teach.
      </PageIntro>
      <div className="mt-12">
        <Band id="kinds" title="Two kinds of class">
          <div className="text-body-l text-ink-2 flex flex-col gap-6">
            <div className="flex flex-col gap-1">
              <h3 className="text-h3 text-ink font-bold">One-to-one</h3>
              <p>
                One learner and one teacher. Choose the teacher, pick one of their open times and
                say what you would like to cover. Each class uses one session credit.
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-h3 text-ink font-bold">Group</h3>
              <p>
                Up to 25 learners in the same grade, at set times. You can join with a plan that
                includes group classes.
              </p>
            </div>
          </div>
        </Band>
        <Band id="booking" title="Booking a class">
          <Steps
            label="Steps for booking a class"
            steps={[
              'Find a class by grade and subject.',
              'Choose a time. Times are shown in Nairobi time.',
              'For a one-to-one class, the teacher confirms your request. A group place is yours straight away.',
              'Join from your account, from 15 minutes before the class starts. We send you reminders.',
            ]}
          />
        </Band>
        <Band id="changes" title="If you need to change it">
          <ul className="text-body-l text-ink-2 flex list-disc flex-col gap-2 pl-5">
            <li>
              Cancel a one-to-one class 24 hours or more before it starts and your session credit
              comes back. After that, the credit is used.
            </li>
            <li>You can move a class to another time twice, 24 hours or more ahead.</li>
            <li>
              If the teacher misses a one-to-one class, tell us. Once we have checked, your credit
              comes back.
            </li>
          </ul>
        </Band>
        <Band id="safety" title="Keeping learners safe">
          <ul className="text-body-l text-ink-2 flex list-disc flex-col gap-2 pl-5">
            <li>
              A learner under 18 can join only after a parent or guardian has linked to their
              account and agreed.
            </li>
            <li>The joining link is shown only to people booked in the class.</li>
            <li>Learners and guardians can raise a concern with our staff, or block a teacher.</li>
          </ul>
          {facts.published.has('Safeguarding') ? (
            <TextLink href={legalHref('Safeguarding')}>Read our safeguarding policy</TextLink>
          ) : null}
        </Band>
        <Band id="start" title="Get started">
          <GetStarted
            signUpOpen={facts.released.has('registration')}
            signIn={{ label: 'Sign in to book', href: '/login' }}
          />
          {facts.released.has('plans') ? (
            <TextLink href="/pricing">See plans and prices</TextLink>
          ) : null}
        </Band>
      </div>
    </div>
  );
}

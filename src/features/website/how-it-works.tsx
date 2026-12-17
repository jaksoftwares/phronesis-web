import { TextLink } from '@/components/ui/link';
import { Band, GetStarted, PAGE, PageIntro, Steps } from './parts';
import type { SiteFacts } from './site-facts';

const when = (open: boolean, step: string) => (open ? [step] : []);

/** How each kind of person uses Phronesis, step by step. Steps of unreleased modules are left out. */
export function HowItWorks({ facts }: { facts: SiteFacts }) {
  const on = (feature: string) => facts.released.has(feature);
  return (
    <div className={PAGE}>
      <PageIntro title="How it works">
        What to do first, and what happens next, for everyone who uses Phronesis.
      </PageIntro>
      <div className="mt-12">
        {on('registration') ? (
          <>
            <Band id="learners" title="For learners">
              <Steps
                label="Steps for learners"
                steps={[
                  'Create a learner account and confirm your email address.',
                  'Tell us your grade and the subjects you study.',
                  'If you are under 18, link a parent or guardian. They need to agree before you can buy anything or join live classes.',
                  ...when(on('library'), 'Open notes and other resources for your subjects.'),
                  ...when(on('assessments'), 'Try questions and assessments, and see your marks.'),
                  ...when(on('classes'), 'Book a live class when you want a teacher’s help.'),
                ]}
              />
              <GetStarted signUpOpen signIn={{ label: 'Sign in', href: '/login' }} />
            </Band>
            <Band id="guardians" title="For parents and guardians">
              <Steps
                label="Steps for parents and guardians"
                steps={[
                  'Create a parent or guardian account and confirm your email address.',
                  'Invite your learner by email, or accept the invitation they send you, and give your consent.',
                  ...when(on('learning'), 'Follow your learner’s progress from your own account.'),
                  ...when(on('plans'), 'Buy a plan for your learner and pay by M-PESA.'),
                  ...when(on('classes'), 'Book live classes for your learner.'),
                ]}
              />
            </Band>
          </>
        ) : null}
        {facts.teachersCanApply ? (
          <Band id="teachers" title="For teachers">
            <Steps
              label="Steps for teachers"
              steps={[
                'Create a teacher account.',
                'Fill in your application and upload your documents.',
                'An academic reviewer checks them and may invite you to a short online interview.',
                'Once approved, accept the teacher agreement and complete onboarding before you start teaching.',
              ]}
            />
            <TextLink href="/apply-to-teach">Apply to teach</TextLink>
          </Band>
        ) : null}
        {on('exam-store') ? (
          <Band id="exam-papers" title="For anyone buying exam papers">
            <Steps
              label="Steps for buying exam papers"
              steps={[
                'Find a paper by grade, subject or year, and look at its preview.',
                'Add it to your cart and check out to get an invoice.',
                'Pay by M-PESA, using the invoice number as the account number.',
                'Once the payment is confirmed, your papers are ready in My papers.',
              ]}
            />
            <TextLink href="/exams">Browse exam papers</TextLink>
          </Band>
        ) : null}
      </div>
    </div>
  );
}

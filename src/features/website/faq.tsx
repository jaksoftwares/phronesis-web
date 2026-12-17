import { TextLink } from '@/components/ui/link';
import { legalHref } from '@/features/legal/documents';
import { Band, PAGE, PageIntro } from './parts';
import type { SiteFacts } from './site-facts';

interface Topic {
  id: string;
  title: string;
  /** Question and answer. */
  items: readonly (readonly [question: string, answer: string])[];
  open: boolean;
  /** Where to read more. */
  link?: { label: string; href: string };
}

/** Questions and answers by topic. Topics about unreleased modules are left out. */
export function questionsFor(facts: SiteFacts): Topic[] {
  const on = (feature: string) => facts.released.has(feature);
  const topics: Topic[] = [
    {
      id: 'phronesis',
      title: 'About Phronesis',
      open: true,
      items: [
        [
          'What is Phronesis?',
          'An online homeschool for Kenyan learners in Junior School (Grades 7 to 9) and Senior School (Grades 10 to 12), following Kenya’s Competency Based Curriculum (CBC).',
        ],
        [
          'What does the name mean?',
          'It is the Greek word for practical wisdom: knowing what is right and being able to do it.',
        ],
      ],
    },
    {
      id: 'accounts',
      title: 'Accounts',
      open: on('registration'),
      items: [
        [
          'Who can create an account?',
          'Learners, and the parents and guardians who support them. You need an email address, which we ask you to confirm.',
        ],
        [
          'Why does a learner under 18 need a parent or guardian?',
          'To keep them safe. A parent or guardian has to link to the learner’s account and agree before the learner can buy anything or join live classes.',
        ],
        [
          'What can a linked parent or guardian see?',
          'The learner’s progress, attendance and payments. Learners aged 18 or over choose what their guardians see.',
        ],
      ],
    },
    {
      id: 'classes',
      title: 'Live classes',
      open: on('classes'),
      items: [
        [
          'Where do classes take place?',
          'Online, over Google Meet. You join from your Phronesis account, from 15 minutes before the class starts.',
        ],
        [
          'Can I cancel a class?',
          'Yes. Cancel a one-to-one class 24 hours or more before it starts and your session credit comes back. After that, the credit is used.',
        ],
        [
          'What if the teacher misses the class?',
          'Report it from your booking. If our staff find that a one-to-one class was missed, your session credit comes back.',
        ],
      ],
    },
    {
      id: 'paying',
      title: 'Paying',
      open: on('plans') || on('exam-store'),
      link: facts.published.has('Refunds')
        ? { label: 'Read our refund policy', href: legalHref('Refunds') }
        : undefined,
      items: [
        [
          'How do I pay?',
          'By M-PESA. You get an invoice, and you use its number as the account number when you pay.',
        ],
        [
          'When can I start using what I paid for?',
          'Once our staff have checked the payment and confirmed it.',
        ],
      ],
    },
    {
      id: 'papers',
      title: 'Exam papers',
      open: on('exam-store'),
      link: facts.published.has('ExamLicence')
        ? { label: 'What you may do with a paper', href: legalHref('ExamLicence') }
        : undefined,
      items: [
        [
          'Can I see a paper before I buy it?',
          'Yes. Papers with a preview show you their first pages, so you can check that the paper suits you.',
        ],
        [
          'How do I get the marking scheme?',
          'Buy the paper first, then ask for its marking scheme from My papers. The paper’s page in the store says whether there is one and what it costs.',
        ],
        ['Do I need a plan to buy exam papers?', 'No. You only need an account.'],
      ],
    },
    {
      id: 'teaching',
      title: 'Teaching',
      open: facts.teachersCanApply,
      items: [
        [
          'How do you check teachers?',
          'An academic reviewer looks at each teacher’s identity, qualifications and experience, and may interview them, before they are approved to teach.',
        ],
      ],
    },
  ];
  return topics.filter((topic) => topic.open);
}

export function Faq({ facts }: { facts: SiteFacts }) {
  return (
    <div className={PAGE}>
      <PageIntro title="Questions and answers" />
      <div className="mt-12">
        {questionsFor(facts).map((topic) => (
          <Band key={topic.id} id={topic.id} title={topic.title}>
            {topic.items.map(([question, answer]) => (
              <div key={question} className="flex flex-col gap-1">
                <h3 className="text-h3 text-ink font-bold">{question}</h3>
                <p className="text-body-l text-ink-2">{answer}</p>
              </div>
            ))}
            {topic.link ? <TextLink href={topic.link.href}>{topic.link.label}</TextLink> : null}
          </Band>
        ))}
        {facts.canContact ? (
          <Band id="more" title="Something else?">
            <TextLink href="/contact">Contact us</TextLink>
          </Band>
        ) : null}
      </div>
    </div>
  );
}

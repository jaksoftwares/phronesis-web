import NextLink from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { TextLink } from '@/components/ui/link';
import { OpenBookArt } from './open-book-art';
import type { SiteFacts } from './site-facts';

interface Offer {
  title: string;
  body: string;
  link?: { label: string; href: string };
}

/** What people can do here today: one entry per released module, and nothing about the others. */
export function offersFor(released: ReadonlySet<string>): Offer[] {
  const offers: (Offer & { feature: string })[] = [
    {
      feature: 'subjects',
      title: 'Subjects set out topic by topic',
      body: 'Each grade and subject follows the CBC curriculum in order, so a learner always knows what comes next.',
      link: { label: 'See the subjects', href: '/subjects' },
    },
    {
      feature: 'library',
      title: 'A library to learn from',
      body: 'Notes and other learning materials, reviewed before they are published.',
    },
    {
      feature: 'classes',
      title: 'Live online classes',
      body: 'Learn with a teacher and ask questions in the lesson, from anywhere in Kenya.',
      link: { label: 'How live classes work', href: '/live-classes' },
    },
    {
      feature: 'assessments',
      title: 'Practice and assessments',
      body: 'Learners try questions, get them marked, and see what to work on.',
    },
    {
      feature: 'learning',
      title: 'Progress parents can follow',
      body: 'Parents and guardians see how their learner is doing from their own account.',
    },
    {
      feature: 'exam-store',
      title: 'Exam papers with marking schemes',
      body: 'Preview a paper before you buy it, then pay by M-PESA.',
      link: { label: 'Browse exam papers', href: '/exams' },
    },
  ];
  return offers.filter((offer) => released.has(offer.feature));
}

const STAGES = [
  {
    name: 'Junior School',
    grades: 'Grades 7 to 9',
    body: 'A broad foundation across the learning areas, with good study habits built early.',
  },
  {
    name: 'Senior School',
    grades: 'Grades 10 to 12',
    body: 'Deeper study in chosen subjects, preparing for what follows school.',
  },
] as const;

/** The public home page. */
export function Home({ facts }: { facts: SiteFacts }) {
  const offers = offersFor(facts.released);
  return (
    <>
      <Hero facts={facts} />

      <section aria-labelledby="stages" className="border-line bg-paper border-y">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20">
          <h2
            id="stages"
            className="font-heading text-h1 text-ink sm:text-display-l max-w-2xl font-semibold"
          >
            For Junior and Senior School
          </h2>
          <div className="mt-8 grid gap-8 md:grid-cols-2 md:gap-12">
            {STAGES.map((stage) => (
              <div key={stage.name} className="border-ink border-t-2 pt-5">
                <h3 className="font-heading text-h2 text-ink font-semibold">{stage.name}</h3>
                <p className="text-body text-gold-text mt-1 font-semibold">{stage.grades}</p>
                <p className="text-body-l text-ink-2 mt-3">{stage.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {offers.length > 0 ? (
        <section
          aria-labelledby="offers"
          className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20"
        >
          <h2 id="offers" className="font-heading text-h1 text-ink sm:text-display-l font-semibold">
            What you can do here
          </h2>
          <ul className="border-line mt-8 border-t">
            {offers.map((offer) => (
              <li
                key={offer.title}
                className="border-line grid gap-2 border-b py-6 md:grid-cols-[2fr_3fr] md:gap-10"
              >
                <h3 className="text-h3 text-ink font-bold">{offer.title}</h3>
                <div className="text-body-l text-ink-2 flex flex-col items-start gap-2">
                  <p>{offer.body}</p>
                  {offer.link ? (
                    <TextLink href={offer.link.href}>{offer.link.label}</TextLink>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section
        aria-labelledby="meaning"
        className={offers.length > 0 ? 'bg-parchment-2 border-line border-t' : undefined}
      >
        <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-14 sm:px-6 sm:py-20 md:grid-cols-[2fr_3fr] md:gap-10">
          <h2
            id="meaning"
            className="font-heading text-h1 text-ink sm:text-display-l font-semibold"
          >
            Why “Phronesis”?
          </h2>
          <div className="text-body-l text-ink-2 reading-width flex flex-col items-start gap-4">
            <p>
              It is the Greek word for practical wisdom: knowing what is right and being able to do
              it. We want learners to leave with strong results, and with the character and
              competence to use what they know.
            </p>
            <TextLink href="/about">More about Phronesis</TextLink>
          </div>
        </div>
      </section>

      {facts.teachersCanApply ? (
        <section aria-labelledby="teach" className="border-line bg-paper border-t">
          <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center">
            <div className="flex flex-col gap-2">
              <h2 id="teach" className="font-heading text-h1 text-ink font-semibold">
                Are you a teacher?
              </h2>
              <p className="text-body-l text-ink-2 max-w-2xl">
                Teach Junior and Senior School learners across Kenya. We check every teacher before
                they teach.
              </p>
            </div>
            <NextLink href="/apply-to-teach" className={buttonVariants({ variant: 'secondary' })}>
              See how to apply
            </NextLink>
          </div>
        </section>
      ) : null}
    </>
  );
}

function Hero({ facts }: { facts: SiteFacts }) {
  const signUp = facts.released.has('registration');
  const store = facts.released.has('exam-store');
  return (
    <section
      aria-labelledby="welcome"
      className="mx-auto grid max-w-[1200px] items-center gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[7fr_5fr] lg:gap-12 lg:py-20"
    >
      <div className="flex flex-col items-start gap-6">
        <h1
          id="welcome"
          className="font-heading text-display-l text-ink sm:text-display-xl font-semibold text-balance"
        >
          Inspiring greatness, changing lives
        </h1>
        <p className="text-body-l text-ink-2 max-w-xl">
          Phronesis is an online homeschool for Kenyan learners in Grades 7 to 12. Our
          Christ-centred education joins academic excellence with practical wisdom and good
          character.
        </p>
        <div className="flex flex-wrap gap-3">
          {signUp ? (
            <NextLink href="/register" className={buttonVariants({ size: 'lg' })}>
              Create an account
            </NextLink>
          ) : null}
          {store ? (
            <NextLink
              href="/exams"
              className={buttonVariants({ size: 'lg', variant: signUp ? 'neutral' : 'primary' })}
            >
              Browse exam papers
            </NextLink>
          ) : null}
          {!signUp || !store ? (
            <NextLink
              href="/about"
              className={buttonVariants({
                size: 'lg',
                variant: signUp || store ? 'neutral' : 'primary',
              })}
            >
              About Phronesis
            </NextLink>
          ) : null}
        </div>
      </div>
      <OpenBookArt className="mx-auto w-full max-w-sm lg:max-w-none" />
    </section>
  );
}

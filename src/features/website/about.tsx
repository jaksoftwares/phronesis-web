import Image from 'next/image';
import { TextLink } from '@/components/ui/link';
import type { SiteFacts } from './site-facts';

const VALUES = [
  'Inspiring greatness, changing lives.',
  'Building knowledge, developing character.',
  'Preparing leaders.',
] as const;

/** The organisation's objectives, from its product document (docs/product, platform repository). */
const AIMS = [
  {
    title: 'Accessibility',
    body: 'Good education should reach a learner wherever they live in Kenya.',
  },
  {
    title: 'Competence',
    body: 'Learners should be able to use what they learn, not only remember it.',
  },
  {
    title: 'Digital learning',
    body: 'Technology should make learning clearer and easier to reach.',
  },
  {
    title: 'Teacher empowerment',
    body: 'Teachers should have the tools and support to do their best work.',
  },
  {
    title: 'Structured learning',
    body: 'Every subject should follow a clear order, so progress can be seen.',
  },
] as const;

export function About({ facts }: { facts: SiteFacts }) {
  return (
    <>
      <section className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 md:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-5">
          <h1 className="font-heading text-display-l text-ink sm:text-display-xl font-semibold text-balance">
            About Phronesis
          </h1>
          <p className="text-body-l text-ink-2 max-w-xl">
            We are committed to accessible, high-quality, Christ-centred education that combines
            academic excellence with practical wisdom, competence and character development.
          </p>
        </div>
        <Image
          src="/brand/web/emblem-512.webp"
          alt="The Phronesis emblem: a tree whose leaves are open books, with rays of light behind it"
          width={288}
          height={288}
          priority
          className="mx-auto h-auto w-48 rounded-lg md:w-72"
        />
      </section>

      <section aria-labelledby="name" className="border-line bg-paper border-y">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-14 sm:px-6 sm:py-20 md:grid-cols-[2fr_3fr] md:gap-10">
          <h2 id="name" className="font-heading text-h1 text-ink sm:text-display-l font-semibold">
            Our name
          </h2>
          <div className="text-body-l text-ink-2 reading-width flex flex-col gap-4">
            <p>
              Phronesis is the Greek word for practical wisdom: knowing what is right and being able
              to do it. It is why we care about character as much as marks.
            </p>
            <p>
              Our emblem says the same. The tree stands for growth, its open books for knowledge
              that branches out, and the rays for wisdom.
            </p>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="values"
        className="mx-auto grid max-w-[1200px] gap-6 px-4 py-14 sm:px-6 sm:py-20 md:grid-cols-[2fr_3fr] md:gap-10"
      >
        <h2 id="values" className="font-heading text-h1 text-ink sm:text-display-l font-semibold">
          What we stand for
        </h2>
        <ul className="font-heading text-h2 text-crimson-deep flex flex-col gap-3 font-semibold">
          {VALUES.map((value) => (
            <li key={value}>{value}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="aims" className="border-line bg-paper border-t">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20">
          <h2 id="aims" className="font-heading text-h1 text-ink sm:text-display-l font-semibold">
            What we aim for
          </h2>
          <dl className="border-line mt-8 border-t">
            {AIMS.map((aim) => (
              <div
                key={aim.title}
                className="border-line grid gap-1 border-b py-5 md:grid-cols-[2fr_3fr] md:gap-10"
              >
                <dt className="text-h3 text-ink font-bold">{aim.title}</dt>
                <dd className="text-body-l text-ink-2">{aim.body}</dd>
              </div>
            ))}
          </dl>
          {facts.teachersCanApply ? (
            <p className="text-body-l text-ink-2 mt-8">
              We check every teacher before they teach.{' '}
              <TextLink href="/apply-to-teach">See how teachers join us</TextLink>
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}

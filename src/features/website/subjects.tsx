import NextLink from 'next/link';
import { Alert, Badge } from '@/components/ui/display';
import { TextLink } from '@/components/ui/link';
import { Breadcrumbs } from '@/components/ui/navigation';
import { RESOURCE_TYPES } from '@/features/content/content';
import type { components } from '@/lib/api/schema';
import { GetStarted, PAGE, PageIntro } from './parts';
import type { SiteFacts } from './site-facts';

type Reference = components['schemas']['ReferenceDataResponse'];
type Outline = components['schemas']['SubjectOutline'];
type LibraryCard = components['schemas']['LibraryCard'];

export const subjectHref = (grade: number | string, code: string) =>
  `/subjects/${Number(grade)}/${code}`;

/** Every grade that offers subjects, with a page for each subject. `reference` is null if it couldn't be read. */
export function Subjects({ reference }: { reference: Reference | null }) {
  const grades = (reference?.grades ?? []).filter((g) => g.subjects.length > 0);
  const levels = new Map((reference?.levels ?? []).map((l) => [l.code, l.name]));
  return (
    <div className={PAGE}>
      <PageIntro title="Subjects">
        What learners study in each grade, following Kenya’s Competency Based Curriculum (CBC).
        Choose a subject to see its topics in order.
      </PageIntro>
      {reference === null ? (
        <Alert tone="warning" title="We couldn't load the subjects" className="mt-10">
          Please refresh the page in a moment.
        </Alert>
      ) : grades.length === 0 ? (
        <p className="text-body-l text-ink-2 mt-10">No subjects are offered right now.</p>
      ) : (
        <>
          <nav aria-label="Grades" className="mt-8">
            <ul className="flex flex-wrap gap-2">
              {grades.map((g) => (
                <li key={g.number}>
                  <a
                    href={`#grade-${Number(g.number)}`}
                    className="border-line-strong bg-paper text-ink hover:bg-parchment-2 inline-flex min-h-11 items-center rounded-md border px-4 font-semibold"
                  >
                    {g.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-10">
            {grades.map((g) => (
              <section
                key={g.number}
                id={`grade-${Number(g.number)}`}
                aria-labelledby={`heading-${Number(g.number)}`}
                className="border-line grid scroll-mt-20 gap-5 border-t py-10 md:grid-cols-[1fr_3fr] md:gap-10"
              >
                <div>
                  <h2
                    id={`heading-${Number(g.number)}`}
                    className="font-heading text-h1 text-ink font-semibold"
                  >
                    {g.name}
                  </h2>
                  {levels.has(g.level) ? (
                    <p className="text-body text-ink-3 mt-1">{levels.get(g.level)}</p>
                  ) : null}
                </div>
                <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
                  {g.subjects.map((s) => (
                    <li key={s.code}>
                      <NextLink
                        href={subjectHref(g.number, s.code)}
                        className="text-body-l text-ink hover:text-crimson inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                      >
                        {s.name}
                      </NextLink>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** One subject in one grade: its topics in order, and a few of the library's resources for it. */
export function SubjectPage({
  outline,
  resources,
  examPapersHref,
  facts,
}: {
  outline: Outline;
  resources: readonly LibraryCard[];
  /** The store's papers for this subject and grade, when it has any. */
  examPapersHref: string | null;
  facts: SiteFacts;
}) {
  const name = `${outline.subjectName}, ${outline.gradeName}`;
  const strands = outline.strands.filter((s) => !s.isArchived);
  return (
    <div className={PAGE}>
      <Breadcrumbs
        className="mb-5"
        items={[{ label: 'Subjects', href: '/subjects' }, { label: name }]}
      />
      <PageIntro title={name}>
        {outline.source ? `Topics are based on the ${outline.source}.` : null}
      </PageIntro>
      <div className="mt-10 grid gap-12 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="topics">
          <h2 id="topics" className="font-heading text-h1 text-ink font-semibold">
            Topics
          </h2>
          {strands.length === 0 ? (
            <p className="text-body-l text-ink-2 mt-4">
              There is no topic list for this subject in {outline.gradeName}.
            </p>
          ) : (
            <ol className="border-line mt-5 border-t">
              {strands.map((strand) => (
                <li key={strand.id} className="border-line border-b py-5">
                  <h3 className="text-h3 text-ink font-bold">
                    {strand.number} {strand.name}
                  </h3>
                  <ul className="text-body-l text-ink-2 mt-2 flex flex-col gap-1">
                    {strand.subStrands
                      .filter((sub) => !sub.isArchived)
                      .map((sub) => (
                        <li key={sub.id}>
                          {sub.number} {sub.name}
                        </li>
                      ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </section>
        <div className="flex flex-col items-start gap-8 self-start">
          {resources.length > 0 ? (
            <section aria-labelledby="resources" className="w-full">
              <h2 id="resources" className="font-heading text-h1 text-ink font-semibold">
                In the library
              </h2>
              <ul className="border-line mt-5 border-t">
                {resources.map((r) => (
                  <li
                    key={r.id}
                    className="border-line flex items-start justify-between gap-4 border-b py-4"
                  >
                    <div>
                      <p className="text-body text-ink font-semibold">{r.title}</p>
                      <p className="text-body-s text-ink-3">{RESOURCE_TYPES[r.type].label}</p>
                    </div>
                    <Badge tone={r.access.level === 'Free' ? 'success' : 'gold'}>
                      {r.access.level === 'Free' ? 'Free' : 'Premium'}
                    </Badge>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {examPapersHref ? (
            <TextLink href={examPapersHref}>Exam papers for {name}</TextLink>
          ) : null}
          <GetStarted
            signUpOpen={facts.released.has('registration')}
            signIn={{ label: 'Sign in to start learning', href: '/login' }}
          />
        </div>
      </div>
    </div>
  );
}

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PublicShell } from '@/components/layout/public-shell';
import { LEGAL_KINDS, legalHref, legalKindAt } from '@/features/legal/documents';
import { PolicyNote } from '@/features/legal/policy-note';
import { About } from '@/features/website/about';
import { Contact } from '@/features/website/contact';
import { Faq, questionsFor } from '@/features/website/faq';
import { HowItWorks } from '@/features/website/how-it-works';
import { LiveClasses } from '@/features/website/live-classes';
import { Pricing } from '@/features/website/pricing';
import { SubjectPage, Subjects } from '@/features/website/subjects';
import { Home } from '@/features/website/home';
import { SiteAccountLinks } from '@/features/website/site-account-links';
import { siteLinks, type SiteFacts } from '@/features/website/site-facts';
import type { Session } from '@/lib/session/permissions';
import { SessionProvider } from '@/lib/session/session-provider';
import { expectNoA11yViolations } from '../axe';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ usePathname: () => '/about' }));

function facts(released: string[] = [], over: Partial<SiteFacts> = {}): SiteFacts {
  return {
    released: new Set(released),
    contact: { name: 'Phronesis Homeschool', email: null, phone: null, address: 'Kenya' },
    canContact: false,
    published: new Set(),
    teachersCanApply: false,
    howItWorksOpen: released.includes('registration') || released.includes('exam-store'),
    ...over,
  };
}

const hrefs = (items: { href: string }[]) => items.map((i) => i.href);

describe('site menu and footer', () => {
  it('links only to pages that are open on a fresh deployment', () => {
    const { nav, footer } = siteLinks(facts());
    expect(hrefs(nav)).toEqual(['/about', '/faq']);
    expect(hrefs(footer)).toEqual(['/', '/about', '/faq', '/login']);
  });

  it('adds each page as it opens', () => {
    const { nav, menu, footer } = siteLinks(
      facts(['registration', 'exam-store', 'subjects', 'classes', 'plans'], {
        canContact: true,
        teachersCanApply: true,
        published: new Set(['Terms', 'Privacy', 'TeacherAgreement', 'Refunds', 'Cookies']),
      })
    );
    expect(hrefs(nav)).toEqual([
      '/how-it-works',
      '/subjects',
      '/live-classes',
      '/exams',
      '/pricing',
      '/about',
    ]);
    // The header has room for six; the phone menu and the footer list them all.
    expect(hrefs(menu).slice(6)).toEqual(['/apply-to-teach', '/faq', '/contact']);
    // The teacher agreement is read while accepting it, and unpublished policies are left out.
    expect(hrefs(footer).filter((href) => href.startsWith('/legal/'))).toEqual([
      '/legal/terms',
      '/legal/privacy',
      '/legal/refunds',
      '/legal/cookies',
    ]);
  });

  it('opens the phone menu with the links and account actions, and closes it on choosing one', async () => {
    const user = userEvent.setup();
    render(
      <PublicShell nav={siteLinks(facts()).nav} footerLinks={[]} menuActions={<p>Account links</p>}>
        <h1>Page</h1>
      </PublicShell>
    );
    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const menu = await screen.findByRole('dialog', { name: 'Menu' });
    expect(within(menu).getByText('Account links')).toBeVisible();
    const about = within(menu).getByRole('link', { name: 'About' });
    expect(about).toHaveAttribute('aria-current', 'page');
    about.addEventListener('click', (e) => e.preventDefault());
    await user.click(about);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The keyboard goes back to where it was.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open menu' })).toHaveFocus());
  });
});

describe('account links', () => {
  it('offers sign-in, and sign-up only while it is open', () => {
    const { rerender } = render(
      <SessionProvider value={{ status: 'anonymous', session: null }}>
        <SiteAccountLinks signUpOpen={false} />
      </SessionProvider>
    );
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('link', { name: 'Create an account' })).not.toBeInTheDocument();
    rerender(
      <SessionProvider value={{ status: 'anonymous', session: null }}>
        <SiteAccountLinks signUpOpen />
      </SessionProvider>
    );
    expect(screen.getByRole('link', { name: 'Create an account' })).toBeVisible();
  });

  it('takes a signed-in person to their own area', async () => {
    const session = {
      surfaces: ['teach', 'account'],
      permissions: [],
    } as unknown as Session;
    render(
      <SessionProvider value={{ status: 'authenticated', session }}>
        <SiteAccountLinks signUpOpen />
      </SessionProvider>
    );
    expect(await screen.findByRole('link', { name: 'Go to my area' })).toHaveAttribute(
      'href',
      '/teach'
    );
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
  });
});

describe('home page', () => {
  it('says nothing about modules that are not released', async () => {
    const { container } = render(<Home facts={facts()} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Inspiring greatness, changing lives'
    );
    expect(screen.queryByRole('heading', { name: 'What you can do here' })).not.toBeInTheDocument();
    expect(screen.queryByText(/\blive\b|exam paper|are you a teacher/i)).not.toBeInTheDocument();
    for (const link of screen.getAllByRole('link')) expect(link).toHaveAttribute('href', '/about');
    await expectNoA11yViolations(container);
  });

  it('shows each released module, sign-up and the invitation to teachers', async () => {
    const { container } = render(
      <Home facts={facts(['registration', 'exam-store', 'classes'], { teachersCanApply: true })} />
    );
    const offers = screen.getByRole('region', { name: 'What you can do here' });
    expect(within(offers).getAllByRole('listitem')).toHaveLength(2);
    expect(within(offers).getByText('Live online classes')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register'
    );
    expect(screen.getByRole('link', { name: 'See how to apply' })).toBeVisible();
    await expectNoA11yViolations(container);
  });
});

describe('about page', () => {
  it('states the values and mentions teachers only when they can apply', async () => {
    const { container, rerender } = render(<About facts={facts()} />);
    expect(screen.getByText('Preparing leaders.')).toBeVisible();
    expect(screen.queryByText(/check every teacher/)).not.toBeInTheDocument();
    rerender(<About facts={facts([], { teachersCanApply: true })} />);
    expect(screen.getByRole('link', { name: 'See how teachers join us' })).toBeVisible();
    await expectNoA11yViolations(container);
  });
});

describe('contact page', () => {
  it('shows the published details as links, and the help page while it is open', async () => {
    const { container } = render(
      <Contact
        facts={facts(['support'], {
          contact: {
            name: 'Phronesis Homeschool',
            email: 'hello@example.org',
            phone: '+254 700 000 000',
            address: 'PO Box 1\nNairobi',
          },
        })}
      />
    );
    expect(screen.getByRole('link', { name: 'hello@example.org' })).toHaveAttribute(
      'href',
      'mailto:hello@example.org'
    );
    expect(screen.getByRole('link', { name: '+254 700 000 000' })).toHaveAttribute(
      'href',
      'tel:+254700000000'
    );
    expect(screen.getByRole('link', { name: 'Go to the help page' })).toHaveAttribute(
      'href',
      '/support'
    );
    await expectNoA11yViolations(container);
  });

  it('leaves out what is not set, and says so when the details could not be loaded', () => {
    const { rerender } = render(<Contact facts={facts()} />);
    expect(screen.queryByText('Email')).not.toBeInTheDocument();
    expect(screen.queryByText('Already have an account?')).not.toBeInTheDocument();
    rerender(<Contact facts={facts([], { contact: null })} />);
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't load our contact details");
  });
});

describe('how it works', () => {
  it('shows only the people and steps that are open', async () => {
    const { container, rerender } = render(<HowItWorks facts={facts(['exam-store'])} />);
    expect(screen.getByRole('heading', { name: 'For anyone buying exam papers' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'For learners' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'For teachers' })).not.toBeInTheDocument();
    rerender(<HowItWorks facts={facts(['registration', 'classes'], { teachersCanApply: true })} />);
    const steps = screen.getByRole('list', { name: 'Steps for learners' });
    expect(within(steps).getByText(/Book a live class/)).toBeVisible();
    expect(within(steps).queryByText(/assessments/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'For teachers' })).toBeVisible();
    await expectNoA11yViolations(container);
  });
});

describe('live classes', () => {
  it('explains both kinds, and links to prices only while plans are on', async () => {
    const { container, rerender } = render(<LiveClasses facts={facts(['classes'])} />);
    expect(screen.getByText(/Each class uses one session credit/)).toBeVisible();
    expect(screen.getByText(/a plan that\s+includes group classes/)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'See plans and prices' })).not.toBeInTheDocument();
    rerender(<LiveClasses facts={facts(['classes', 'plans'])} />);
    expect(screen.getByRole('link', { name: 'See plans and prices' })).toBeVisible();
    await expectNoA11yViolations(container);
  });
});

describe('policies', () => {
  it('names only the published ones, and links to them where they matter', async () => {
    const { container, rerender } = render(
      <PolicyNote
        kinds={['ExamLicence', 'Refunds']}
        published={new Set(['ExamLicence', 'Refunds'])}
        before="Before you buy"
      />
    );
    expect(container).toHaveTextContent(/Before you buy, read our exam paper licence.* and refund/);
    expect(screen.getByRole('link', { name: /exam paper licence/ })).toHaveAttribute(
      'href',
      '/legal/exam-licence'
    );
    await expectNoA11yViolations(container);
    rerender(<PolicyNote kinds={['Refunds']} published={new Set()} before="Before you buy" />);
    expect(container).toBeEmptyDOMElement();

    rerender(<LiveClasses facts={facts(['classes'])} />);
    expect(screen.queryByRole('link', { name: /safeguarding/ })).not.toBeInTheDocument();
    rerender(<LiveClasses facts={facts(['classes'], { published: new Set(['Safeguarding']) })} />);
    expect(screen.getByRole('link', { name: 'Read our safeguarding policy' })).toBeVisible();
  });

  it('knows each document by its address', () => {
    for (const kind of LEGAL_KINDS)
      expect(legalKindAt(legalHref(kind).replace('/legal/', ''))).toBe(kind);
    expect(legalKindAt('unknown')).toBeNull();
  });
});

describe('pricing', () => {
  const plan = (over: object) => ({
    id: 'p1',
    code: 'learner-month',
    audience: 'Learner' as const,
    name: 'Learner month',
    description: null,
    price: 1500,
    currency: 'KES',
    duration: 'P1M',
    entitlements: [{ key: 'class.session_credits', quantity: 4, grades: null }],
    ...over,
  });

  it('shows the plans on sale, and teacher plans only while teachers can apply', async () => {
    const plans = [plan({}), plan({ id: 'p2', audience: 'Teacher', name: 'Arena' })];
    const { container, rerender } = render(<Pricing facts={facts(['plans'])} plans={plans} />);
    expect(screen.getByText('KES 1,500')).toBeVisible();
    expect(screen.getByText(/for 1 month/)).toBeVisible();
    expect(screen.getByText('Live session credits: 4')).toBeVisible();
    expect(screen.queryByText('Arena')).not.toBeInTheDocument();
    rerender(<Pricing facts={facts(['plans'], { teachersCanApply: true })} plans={plans} />);
    expect(screen.getByText('Arena')).toBeVisible();
    await expectNoA11yViolations(container);
  });

  it('tells apart no plans and plans that could not be loaded', () => {
    const { rerender } = render(<Pricing facts={facts(['plans'])} plans={[]} />);
    expect(screen.getByText('No plans are on sale right now.')).toBeVisible();
    rerender(<Pricing facts={facts(['plans'])} plans={null} />);
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't load the plans");
    expect(screen.queryByText('No plans are on sale right now.')).not.toBeInTheDocument();
  });
});

describe('subjects', () => {
  it('lists each grade that offers subjects, linking to their pages', async () => {
    const { container, rerender } = render(
      <Subjects
        reference={{
          counties: [],
          levels: [{ code: 'junior', name: 'Junior School' }],
          grades: [
            {
              number: 7,
              name: 'Grade 7',
              level: 'junior',
              subjects: [{ code: 'agriculture_and_nutrition', name: 'Agriculture' }],
            },
            { number: 12, name: 'Grade 12', level: 'senior', subjects: [] },
          ],
        }}
      />
    );
    expect(screen.getByRole('link', { name: 'Agriculture' })).toHaveAttribute(
      'href',
      '/subjects/7/agriculture_and_nutrition'
    );
    expect(screen.getByText('Junior School')).toBeVisible();
    expect(screen.queryByText('Grade 12')).not.toBeInTheDocument();
    await expectNoA11yViolations(container);
    rerender(<Subjects reference={null} />);
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't load the subjects");
  });

  it('shows a subject topic by topic, with library and store links when there are any', async () => {
    const sub = { lessons: null, outcomes: [], prerequisites: [] };
    const outline = {
      offeringId: 'o1',
      grade: 7,
      gradeName: 'Grade 7',
      subjectCode: 'mathematics',
      subjectName: 'Mathematics',
      isOffered: true,
      source: null,
      strands: [
        {
          id: 's1',
          number: '1.0',
          name: 'Numbers',
          isArchived: false,
          subStrands: [
            { ...sub, id: 'a', number: '1.1', name: 'Whole numbers', isArchived: false },
            { ...sub, id: 'b', number: '1.2', name: 'Old topic', isArchived: true },
          ],
        },
      ],
    };
    const { container, rerender } = render(
      <SubjectPage
        outline={outline}
        resources={[]}
        examPapersHref="/exams?grade=7&subject=mathematics"
        facts={facts(['subjects'])}
      />
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mathematics, Grade 7');
    expect(screen.getByText('1.1 Whole numbers')).toBeVisible();
    expect(screen.queryByText(/Old topic/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'In the library' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Exam papers for Mathematics, Grade 7' })
    ).toBeVisible();
    await expectNoA11yViolations(container);
    rerender(
      <SubjectPage
        outline={{ ...outline, strands: [] }}
        resources={[]}
        examPapersHref={null}
        facts={facts(['subjects'])}
      />
    );
    expect(screen.getByText(/There is no topic list/)).toBeVisible();
    expect(screen.queryByRole('link', { name: /Exam papers for/ })).not.toBeInTheDocument();
  });
});

describe('questions and answers', () => {
  it('answers only about what is open', async () => {
    expect(questionsFor(facts()).map((topic) => topic.id)).toEqual(['phronesis']);
    const { container } = render(
      <Faq facts={facts(['registration', 'plans'], { canContact: true })} />
    );
    expect(screen.getByRole('heading', { name: 'How do I pay?' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Live classes' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contact us' })).toBeVisible();
    await expectNoA11yViolations(container);
  });
});

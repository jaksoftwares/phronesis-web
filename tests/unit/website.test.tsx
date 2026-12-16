import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PublicShell } from '@/components/layout/public-shell';
import { About } from '@/features/website/about';
import { Contact } from '@/features/website/contact';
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
    termsPublished: false,
    privacyPublished: false,
    teachersCanApply: false,
    ...over,
  };
}

const hrefs = (items: { href: string }[]) => items.map((i) => i.href);

describe('site menu and footer', () => {
  it('links only to pages that are open on a fresh deployment', () => {
    const { nav, footer } = siteLinks(facts());
    expect(hrefs(nav)).toEqual(['/about']);
    expect(hrefs(footer)).toEqual(['/', '/about', '/login']);
  });

  it('adds each page as it opens', () => {
    const { nav, footer } = siteLinks(
      facts(['exam-store'], {
        canContact: true,
        teachersCanApply: true,
        termsPublished: true,
        privacyPublished: true,
      })
    );
    expect(hrefs(nav)).toEqual(['/about', '/exams', '/apply-to-teach', '/contact']);
    expect(hrefs(footer)).toEqual(expect.arrayContaining(['/legal/terms', '/legal/privacy']));
  });

  it('opens the phone menu with the links and account actions, and closes it on choosing one', async () => {
    const user = userEvent.setup();
    render(
      <PublicShell nav={siteLinks(facts()).nav} footerLinks={[]} menuActions={<p>Account links</p>}>
        <h1>Page</h1>
      </PublicShell>
    );
    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const menu = screen.getByRole('dialog', { name: 'Menu' });
    expect(within(menu).getByText('Account links')).toBeVisible();
    const about = within(menu).getByRole('link', { name: 'About' });
    expect(about).toHaveAttribute('aria-current', 'page');
    about.addEventListener('click', (e) => e.preventDefault());
    await user.click(about);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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

  it('takes a signed-in person to their own area', () => {
    const session = {
      surfaces: ['teach', 'account'],
      permissions: [],
    } as unknown as Session;
    render(
      <SessionProvider value={{ status: 'authenticated', session }}>
        <SiteAccountLinks signUpOpen />
      </SessionProvider>
    );
    expect(screen.getByRole('link', { name: 'Go to my area' })).toHaveAttribute('href', '/teach');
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

import { Alert } from '@/components/ui/display';
import { TextLink } from '@/components/ui/link';
import type { SiteFacts } from './site-facts';

/** How to reach Phronesis: the details staff publish in the console, and the help desk for account holders. */
export function Contact({ facts }: { facts: SiteFacts }) {
  const { contact } = facts;
  const helpDesk = facts.released.has('support');
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="font-heading text-display-l text-ink sm:text-display-xl font-semibold text-balance">
        Contact us
      </h1>
      {contact === null ? (
        <Alert tone="warning" title="We couldn't load our contact details" className="mt-8">
          Please refresh the page in a moment.
        </Alert>
      ) : (
        <dl className="border-line mt-8 max-w-3xl border-t">
          {contact.email ? (
            <Detail label="Email">
              <a
                href={`mailto:${contact.email}`}
                className="text-crimson font-semibold break-all hover:underline"
              >
                {contact.email}
              </a>
            </Detail>
          ) : null}
          {contact.phone ? (
            <Detail label="Phone">
              <a
                href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}
                className="text-crimson font-semibold hover:underline"
              >
                {contact.phone}
              </a>
            </Detail>
          ) : null}
          {contact.address ? (
            <Detail label="Address">
              <span className="whitespace-pre-line">{contact.address}</span>
            </Detail>
          ) : null}
        </dl>
      )}
      {helpDesk ? (
        <section aria-labelledby="help" className="mt-12 flex max-w-3xl flex-col items-start gap-3">
          <h2 id="help" className="font-heading text-h1 text-ink font-semibold">
            Already have an account?
          </h2>
          <p className="text-body-l text-ink-2">
            Send your question from the help page. We can see your account there, so we can help
            sooner, and you can follow our replies.
          </p>
          <TextLink href="/support">Go to the help page</TextLink>
        </section>
      ) : null}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-line grid gap-1 border-b py-5 sm:grid-cols-[10rem_1fr] sm:gap-6">
      <dt className="text-body-l text-ink font-bold">{label}</dt>
      <dd className="text-body-l text-ink-2">{children}</dd>
    </div>
  );
}

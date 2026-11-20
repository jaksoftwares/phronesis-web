import Markdown, { type Components } from 'react-markdown';

/**
 * Renders legal text written in Markdown by Phronesis. Raw HTML in the source is not rendered
 * (react-markdown's default), so published text can never inject markup or scripts.
 */
const components: Components = {
  h1: ({ children }) => (
    <h2 className="font-heading text-h2 text-ink mt-8 font-semibold">{children}</h2>
  ),
  h2: ({ children }) => (
    <h2 className="font-heading text-h2 text-ink mt-8 font-semibold">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="font-heading text-h3 text-ink mt-6 font-semibold">{children}</h3>
  ),
  p: ({ children }) => <p className="text-body text-ink-2 mt-3">{children}</p>,
  ul: ({ children }) => (
    <ul className="text-body text-ink-2 mt-3 list-disc space-y-1 pl-6">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="text-body text-ink-2 mt-3 list-decimal space-y-1 pl-6">{children}</ol>
  ),
  a: ({ children, href }) => (
    <a
      href={href}
      className="text-crimson font-semibold underline underline-offset-2"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  ),
  strong: ({ children }) => <strong className="text-ink font-semibold">{children}</strong>,
};

export function LegalText({ markdown }: { markdown: string }) {
  return (
    <div className="max-w-prose">
      <Markdown components={components}>{markdown}</Markdown>
    </div>
  );
}

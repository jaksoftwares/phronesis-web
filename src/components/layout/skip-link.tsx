/** Skip link: the first focusable element on every page. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="bg-crimson text-on-crimson sr-only z-[60] rounded-md px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      Skip to main content
    </a>
  );
}

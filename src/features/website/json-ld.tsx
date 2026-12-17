/** JSON for a script tag: "<" is escaped so the data can never close the tag. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** Structured data for search engines. Browsers don't run it, so the Content Security Policy doesn't apply. */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      // Escaped by scriptJson: the data cannot close the tag.
      dangerouslySetInnerHTML={{ __html: scriptJson(data) }}
    />
  );
}

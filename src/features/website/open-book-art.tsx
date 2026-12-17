/** Line drawing for the home page: an open book with light and new growth rising from it (brand §6). Decorative. */
export function OpenBookArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 480 400"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <g className="stroke-gold animate-fade-in" strokeWidth="1.5">
        {RAYS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g className="stroke-ink" strokeWidth="2.25">
        {/* The stem and its branches */}
        <path d="M240 286C240 240 238 206 240 120" />
        <path d="M240 250C214 238 196 216 188 184" />
        <path d="M240 250C266 238 284 216 292 184" />
        <path d="M240 202C224 192 212 176 208 148" />
        <path d="M240 202C256 192 268 176 272 148" />
        {/* The book */}
        <path d="M240 308C204 280 138 272 72 284V346C138 334 204 342 240 366C276 342 342 334 408 346V284C342 272 276 280 240 308Z" />
        <path d="M240 308V366" />
        <path d="M72 296L58 300V362C130 348 204 354 240 378C276 354 350 348 422 362V300L408 296" />
      </g>
      <g className="stroke-line-strong" strokeWidth="1.5">
        <path d="M96 300C140 295 184 300 216 314" />
        <path d="M96 314C140 309 184 314 216 328" />
        <path d="M96 328C132 324 166 327 194 337" />
        <path d="M384 300C340 295 296 300 264 314" />
        <path d="M384 314C340 309 296 314 264 328" />
        <path d="M384 328C348 324 314 327 286 337" />
      </g>
      <g className="stroke-crimson fill-paper" strokeWidth="2.25">
        {LEAVES.map(([x, y, turn]) => (
          <path
            key={`${x}-${y}`}
            d="M0 0C-12 -10 -13 -26 0 -40C13 -26 12 -10 0 0ZM0 -4V-28"
            transform={`translate(${x} ${y}) rotate(${turn})`}
          />
        ))}
      </g>
    </svg>
  );
}

/** Where each leaf meets its branch, and which way it leans. */
const LEAVES = [
  [240, 120, 0],
  [208, 148, -22],
  [272, 148, 22],
  [188, 184, -34],
  [292, 184, 34],
  [214, 232, -62],
  [266, 232, 62],
] as const;

/** A fan of light behind the branches, alternately long and short. */
const RAYS = [
  'M66 230L22 218',
  'M84 182L52 164',
  'M106 136L68 106',
  'M138 98L114 70',
  'M176 68L158 26',
  'M220 52L216 28',
  'M260 52L264 28',
  'M304 68L322 26',
  'M342 98L366 70',
  'M374 136L412 106',
  'M396 182L428 164',
  'M414 230L458 218',
];

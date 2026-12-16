'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/layout/app-shell';
import { Skeleton } from '@/components/ui/display';
import { TextLink } from '@/components/ui/link';
import { useEnabledFeatures } from '@/features/platform/use-enabled-features';
import { useApi } from '@/lib/api/provider';
import { isReleasedBy, type FeatureGate } from '@/lib/feature-gate';
import { formatDate, formatDateTime } from '@/lib/format';
import { usePermission } from '@/lib/session/session-provider';
import { Figure, PeriodForm, ReportError } from './report-parts';
import {
  FIGURE_FEATURES,
  REPORTS,
  SECTION_FEATURES,
  startOfMonth,
  today,
  written,
} from './reports';

/** Staff Console → Dashboard: how Phronesis is doing, beside the same number of days before. */
export function Dashboard() {
  const features = useEnabledFeatures();
  const opensConcerns = usePermission('safeguarding.concerns');
  const [period, setPeriod] = useState(() => ({ from: startOfMonth(), to: today() }));
  const dashboard = useApi().query.useQuery('get', '/api/v1/reports/dashboard', {
    params: { query: period },
  });
  const released = (gate: FeatureGate | undefined) => isReleasedBy(gate, (f) => features.has(f));
  const d = dashboard.data;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={
          d
            ? `${formatDate(d.from)} to ${formatDate(d.to)}, beside ${formatDate(d.previousFrom)} to ${formatDate(d.previousTo)}. Figures marked “now” are as at ${formatDateTime(d.asOf)}.`
            : 'How Phronesis is doing.'
        }
        actions={<TextLink href="/staff/reports">All reports</TextLink>}
      />
      <PeriodForm value={period} onApply={setPeriod} />
      {dashboard.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : dashboard.isError ? (
        <ReportError error={dashboard.error} onRetry={() => void dashboard.refetch()} />
      ) : (
        <div className="flex flex-col gap-8">
          {dashboard.data.sections
            .filter((s) => released(SECTION_FEATURES[s.key]))
            .map((s) => (
              <section
                key={s.key}
                aria-labelledby={`section-${s.key}`}
                className="flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h2 id={`section-${s.key}`} className="font-heading text-h3 text-ink">
                    {s.name}
                  </h2>
                  {s.report ? (
                    <TextLink
                      href={`/staff/reports/${REPORTS[s.report].slug}?from=${period.from}&to=${period.to}`}
                      className="text-body-s"
                    >
                      {`${REPORTS[s.report].name} report`}
                    </TextLink>
                  ) : null}
                </div>
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                  {s.figures
                    .filter((f) => released(FIGURE_FEATURES[f.key]))
                    .map((f) => (
                      <Figure
                        key={f.key}
                        name={f.now ? `${f.name} now` : f.name}
                        value={f.value}
                        unit={f.unit}
                        hints={[
                          f.now || f.previous === null
                            ? null
                            : `${written(f.previous, f.unit)} in the period before`,
                          f.note,
                        ]}
                      >
                        {f.key === 'openConcerns' && opensConcerns ? (
                          <dd className="text-body-s">
                            <TextLink href="/staff/concerns">See concerns</TextLink>
                          </dd>
                        ) : null}
                      </Figure>
                    ))}
                </dl>
              </section>
            ))}
        </div>
      )}
    </>
  );
}

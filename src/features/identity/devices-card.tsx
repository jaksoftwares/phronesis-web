'use client';

import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, Badge, Card, CardBody, CardHeader, Skeleton } from '@/components/ui/display';
import { ErrorState } from '@/components/ui/states';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';
import { formatDateTime } from '@/lib/format';

type Device = components['schemas']['MySession'];

function DeviceIcon({ name }: { name: string }) {
  const Icon = /iPad/.test(name) ? Tablet : /Android|iPhone/.test(name) ? Smartphone : Monitor;
  return <Icon className="text-ink-3 mt-0.5 size-5 shrink-0" aria-hidden="true" />;
}

/** Where the person is signed in, with a way to sign out any other device, or all of them. */
export function DevicesCard() {
  const api = useApi();
  const devices = api.query.useQuery('get', '/api/v1/me/sessions');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ending, setEnding] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  async function endOne(device: Device) {
    setError(null);
    setNotice(null);
    setEnding(device.id);
    try {
      await api.fetch.DELETE('/api/v1/me/sessions/{id}', { params: { path: { id: device.id } } });
      setNotice(`${device.device} has been signed out.`);
    } catch (e) {
      setError(userMessage(e));
    } finally {
      setEnding(null);
      await devices.refetch();
    }
  }

  async function endOthers() {
    setError(null);
    setNotice(null);
    try {
      const { data } = await api.fetch.POST('/api/v1/me/sessions/end-others');
      const ended = Number(data?.ended ?? 0);
      setNotice(
        ended === 1
          ? '1 other device has been signed out.'
          : `${ended} other devices have been signed out.`
      );
    } catch (e) {
      setError(userMessage(e));
      throw e;
    } finally {
      await devices.refetch();
    }
  }

  const list = devices.data ?? [];
  const others = list.filter((d) => !d.current).length;

  return (
    <Card className="max-w-2xl">
      <CardHeader
        title="Where you're signed in"
        description="If you don't recognise a device, sign it out and change your password."
      />
      <CardBody className="flex flex-col gap-5">
        {notice ? <Alert tone="success" title={notice} /> : null}
        {error ? (
          <Alert tone="danger" title="That didn't work">
            {error}
          </Alert>
        ) : null}
        {devices.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : devices.isError ? (
          <ErrorState error={devices.error} onRetry={() => void devices.refetch()} />
        ) : (
          <ul className="divide-line flex flex-col divide-y" aria-label="Signed-in devices">
            {list.map((device) => (
              <li
                key={device.id}
                className="flex flex-wrap items-start gap-3 py-4 first:pt-0 last:pb-0"
              >
                <DeviceIcon name={device.device} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-body text-ink flex flex-wrap items-center gap-2 font-semibold">
                    {device.device}
                    {device.current ? <Badge tone="success">This device</Badge> : null}
                  </p>
                  <p className="text-body-s text-ink-2">
                    {device.current
                      ? 'Active now'
                      : `Last active ${formatDateTime(device.lastActiveAt)}`}
                    {device.ipAddress ? ` · ${device.ipAddress}` : null}
                  </p>
                  <p className="text-body-s text-ink-3">
                    Signed in {formatDateTime(device.startedAt)}
                  </p>
                </div>
                {device.current ? null : (
                  <Button
                    variant="neutral"
                    size="sm"
                    aria-label={`Sign out ${device.device}`}
                    loading={ending === device.id}
                    onClick={() => void endOne(device)}
                  >
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {others > 0 ? (
          <div>
            <Button variant="secondary" onClick={() => setConfirmAll(true)}>
              Sign out all other devices
            </Button>
          </div>
        ) : null}
        <ConfirmDialog
          open={confirmAll}
          onOpenChange={setConfirmAll}
          title="Sign out all other devices?"
          description={`${others === 1 ? '1 other device' : `${others} other devices`} will need your password (and two-step code, if it's on) to sign in again. This device stays signed in.`}
          confirmLabel="Sign them out"
          tone="destructive"
          onConfirm={endOthers}
        />
      </CardBody>
    </Card>
  );
}

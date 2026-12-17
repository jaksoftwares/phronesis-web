'use client';

import { useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { todayInKenya } from '@/features/people/details-forms';
import { userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import { RESTRICTIONS, type RestrictionKind } from './safeguarding';

/** A button that asks for words before acting. Stays open, keeping what was typed, when the action fails. */
export function WriteAndDo({
  label,
  title,
  description,
  field,
  hint,
  confirm,
  done,
  variant = 'neutral',
  destructive = false,
  act,
}: {
  label: string;
  title: string;
  description?: string;
  field: string;
  hint?: string;
  confirm: string;
  done: string;
  variant?: ButtonProps['variant'];
  destructive?: boolean;
  act: (text: string) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      await act(text.trim());
      toast.success(done);
      setOpen(false);
      setText('');
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <DialogContent
        title={title}
        description={description}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant={destructive ? 'destructive' : 'primary'}
              loading={busy}
              disabled={!text.trim()}
              onClick={() => void run()}
            >
              {confirm}
            </Button>
          </>
        }
      >
        <Field label={field} hint={hint} required>
          <Textarea
            rows={4}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

/** Hides a published resource from everyone while staff look into it. */
export function TakeDownButton({
  resourceId,
  concernId = null,
  onDone,
}: {
  resourceId: string;
  concernId?: string | null;
  onDone: () => Promise<unknown>;
}) {
  const api = useApi();
  return (
    <WriteAndDo
      label="Take down"
      title="Take this resource down?"
      description="It is hidden from everyone at once, people who bought it included. Under Takedowns you decide whether it comes back."
      field="Why is it being taken down?"
      hint="The authors read this."
      confirm="Take it down"
      done="Taken down. The authors are being told."
      destructive
      act={async (reason) => {
        await api.fetch.POST('/api/v1/admin/takedowns/{resourceId}', {
          params: { path: { resourceId } },
          body: { reason, concernId },
        });
        await onDone();
      }}
    />
  );
}

/** Stops someone from booking, teaching, asking in classes or publishing. */
export function RestrictButton({
  person,
  concernId = null,
  onDone,
}: {
  person: { id: string; name: string };
  concernId?: string | null;
  onDone: () => Promise<unknown>;
}) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('');
  const [reason, setReason] = useState('');
  const [lastDay, setLastDay] = useState('');
  const [busy, setBusy] = useState(false);

  async function restrict() {
    setBusy(true);
    try {
      await api.fetch.POST('/api/v1/admin/users/{id}/restrictions', {
        params: { path: { id: person.id } },
        body: {
          kind: kind as RestrictionKind,
          reason: reason.trim(),
          // To the end of that day in Kenya.
          endsAt: lastDay ? `${lastDay}T23:59:59+03:00` : null,
          concernId,
        },
      });
      toast.success(`Restricted. ${person.name} is being told.`);
      setOpen(false);
      setKind('');
      setReason('');
      setLastDay('');
      await onDone();
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button variant="neutral" onClick={() => setOpen(true)}>
        Add a restriction
      </Button>
      <DialogContent
        title={`Restrict ${person.name}`}
        description="They can still sign in and use everything else. To stop them signing in, suspend the account instead."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              loading={busy}
              disabled={!kind || !reason.trim()}
              onClick={() => void restrict()}
            >
              Restrict
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field
            label="What can’t they do?"
            hint={
              kind === 'Teaching'
                ? 'Classes already planned stay: cancel them or give them to another teacher.'
                : undefined
            }
            required
          >
            <Select
              value={kind}
              placeholder="Choose one"
              onValueChange={setKind}
              options={(Object.keys(RESTRICTIONS) as RestrictionKind[]).map((k) => ({
                value: k,
                label: RESTRICTIONS[k].label,
              }))}
            />
          </Field>
          <Field label="Why?" hint="They read this." required>
            <Textarea
              rows={4}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <Field
            label="Last day"
            optionalText="optional"
            hint="Leave it out to keep it until someone lifts it."
          >
            <Input
              type="date"
              min={todayInKenya()}
              value={lastDay}
              onChange={(e) => setLastDay(e.target.value)}
            />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

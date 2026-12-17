'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { isApiError, userMessage } from '@/lib/api/errors';
import { useApi } from '@/lib/api/provider';
import type { ConcernSubject } from './safeguarding';

/** Opens a form telling safeguarding staff about a person, a resource, a class post, or anything else. */
export function ReportConcern({
  subject,
  subjectId = null,
  about,
  label = 'Report a concern',
  variant = 'tertiary',
  size = 'sm',
}: {
  subject: Exclude<ConcernSubject, 'Class'>;
  /** The account, resource, question or answer it is about; leave out for Other. */
  subjectId?: string | null;
  /** Who or what it is about, in words the person recognises. */
  about?: string;
  label?: string;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [inDanger, setInDanger] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.fetch.POST('/api/v1/me/concerns', {
        body: { subject, subjectId, description: text.trim(), inDanger },
      });
      toast.success(`Thank you for telling us. Your reference is ${data!.reference}.`);
      setText('');
      setInDanger(false);
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['get', '/api/v1/me/concerns'] });
    } catch (e) {
      setError((isApiError(e) ? e.fieldErrors.description?.[0] : undefined) ?? userMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Button
        variant={variant}
        size={size}
        leadingIcon={<Flag aria-hidden="true" />}
        onClick={() => setOpen(true)}
        aria-label={about ? `${label}: ${about}` : undefined}
      >
        {label}
      </Button>
      <DialogContent
        title="Report a concern"
        description={`${about ? `About ${about}. ` : ''}Only Phronesis staff who handle safeguarding read this.`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="neutral" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button loading={busy} disabled={!text.trim()} onClick={() => void send()}>
              Send to staff
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field
            label="What worries you?"
            hint="What happened, when, and who was involved."
            required
            error={error ?? undefined}
          >
            <Textarea
              rows={6}
              maxLength={4000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <Checkbox
            label="Someone may be in danger now"
            checked={inDanger}
            onCheckedChange={(on) => setInDanger(on === true)}
          />
          {inDanger ? (
            <Alert tone="danger" title="Call for help first">
              Call 999 for the police or an ambulance, or 116 for Childline Kenya. We read reports
              like this first, but we are not an emergency service.
            </Alert>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

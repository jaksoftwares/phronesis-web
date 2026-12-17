'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { serverErrors, type Errors } from '@/features/people/details-forms';

export interface ItemField {
  name: string;
  label: string;
  hint?: string;
  kind?: 'text' | 'number' | 'textarea';
  required?: boolean;
  /** Short fields (codes, numbers) are narrower. */
  narrow?: boolean;
}

export type ItemValues = Record<string, string>;

/**
 * A small form in a dialog, for adding or changing one curriculum item. `onSubmit` throws the API's error,
 * which is shown next to the matching field (or above the form when it names none).
 */
export function ItemDialog({
  open,
  onClose,
  title,
  description,
  fields,
  initial,
  submitLabel,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  fields: readonly ItemField[];
  initial?: ItemValues;
  submitLabel: string;
  onSubmit: (values: ItemValues) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open ? (
        <DialogContent title={title} description={description}>
          <ItemForm
            fields={fields}
            initial={initial}
            submitLabel={submitLabel}
            onSubmit={onSubmit}
            onDone={onClose}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function ItemForm({
  fields,
  initial,
  submitLabel,
  onSubmit,
  onDone,
}: {
  fields: readonly ItemField[];
  initial?: ItemValues;
  submitLabel: string;
  onSubmit: (values: ItemValues) => Promise<void>;
  onDone: () => void;
}) {
  const [values, setValues] = useState<ItemValues>(() =>
    Object.fromEntries(fields.map((f) => [f.name, initial?.[f.name] ?? '']))
  );
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    for (const f of fields)
      if (f.required && !values[f.name]?.trim())
        found[f.name] = `Enter the ${f.label.toLowerCase()}.`;
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      await onSubmit(values);
      onDone();
    } catch (e) {
      const { fields: byField, message } = serverErrors(e);
      setErrors(byField);
      const unmatched = Object.entries(byField).find(([k]) => !fields.some((f) => f.name === k));
      setFormError(message ?? unmatched?.[1] ?? null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {formError ? (
        <Alert tone="danger" title="Not saved">
          {formError}
        </Alert>
      ) : null}
      {fields.map((f) => (
        <Field
          key={f.name}
          label={f.label}
          hint={f.hint}
          error={errors[f.name]}
          required={f.required}
          className={f.narrow ? 'max-w-xs' : undefined}
        >
          {f.kind === 'textarea' ? (
            <Textarea
              rows={3}
              value={values[f.name]}
              onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
            />
          ) : (
            <Input
              inputMode={f.kind === 'number' ? 'numeric' : undefined}
              value={values[f.name]}
              onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
            />
          )}
        </Field>
      ))}
      <div className="flex flex-wrap justify-end gap-3">
        <DialogClose asChild>
          <Button variant="neutral" disabled={busy}>
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

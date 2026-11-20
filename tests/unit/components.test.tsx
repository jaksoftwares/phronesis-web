import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button, IconButton } from '@/components/ui/button';
import { Checkbox, RadioGroup, Switch } from '@/components/ui/choice';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Alert, ProgressBar, StatusPill } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { FileUpload } from '@/components/ui/file-upload';
import { Input } from '@/components/ui/input';
import { Breadcrumbs, Pagination, Stepper } from '@/components/ui/navigation';
import { ErrorState } from '@/components/ui/states';
import { DataTable } from '@/components/ui/table';
import { ApiError } from '@/lib/api/errors';
import { expectNoA11yViolations } from '../axe';

describe('Button', () => {
  it('announces and blocks while loading', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Submit payment
      </Button>
    );
    const button = screen.getByRole('button', { name: 'Submit payment' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button).catch(() => {});
    expect(onClick).not.toHaveBeenCalled();
  });

  it('gives icon buttons an accessible name', () => {
    render(<IconButton label="Close" icon={<svg />} />);
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });
});

describe('Field', () => {
  it('links label, hint and error to the control', async () => {
    const { container } = render(
      <Field
        label="M-PESA code"
        hint="10 characters, from your confirmation SMS"
        error="Enter the code"
        required
      >
        <Input />
      </Field>
    );
    const input = screen.getByLabelText(/M-PESA code/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-required', 'true');
    expect(input).toHaveAccessibleDescription(
      '10 characters, from your confirmation SMS Enter the code'
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the code');
    await expectNoA11yViolations(container);
  });
});

describe('choices', () => {
  it('are labelled and operable by keyboard', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <div>
        <Checkbox label="I agree to the terms" />
        <RadioGroup
          aria-label="Plan"
          options={[
            { value: 'month', label: 'Monthly' },
            { value: 'year', label: 'Yearly' },
          ]}
        />
        <Switch label="Email reminders" />
      </div>
    );
    await user.click(screen.getByLabelText('I agree to the terms'));
    expect(screen.getByRole('checkbox', { name: 'I agree to the terms' })).toHaveAttribute(
      'data-state',
      'checked'
    );
    await user.click(screen.getByLabelText('Yearly'));
    expect(screen.getByRole('radio', { name: 'Yearly' })).toBeChecked();
    await user.click(screen.getByRole('switch', { name: 'Email reminders' }));
    expect(screen.getByRole('switch', { name: 'Email reminders' })).toBeChecked();
    await expectNoA11yViolations(container);
  });
});

describe('ConfirmDialog', () => {
  function Harness({ onConfirm }: { onConfirm: () => Promise<void> }) {
    const [open, setOpen] = useState(true);
    return (
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Reject this payment?"
        description="The payer will be told to check the M-PESA code."
        confirmLabel="Reject payment"
        tone="destructive"
        onConfirm={onConfirm}
      />
    );
  }

  it('names the action, runs it and closes', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(<Harness onConfirm={onConfirm} />);
    const dialog = screen.getByRole('dialog', { name: 'Reject this payment?' });
    expect(dialog).toHaveAccessibleDescription('The payer will be told to check the M-PESA code.');
    await userEvent.click(screen.getByRole('button', { name: 'Reject payment' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('stays open when the action fails', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('network'));
    render(<Harness onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reject payment' })).catch(() => {});
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Reject payment' })).not.toBeDisabled()
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('FileUpload', () => {
  it('rejects wrong types and oversize files before upload', async () => {
    const onReject = vi.fn();
    const onValueChange = vi.fn();
    render(
      <Field label="Payment confirmation">
        <FileUpload
          accept={['.pdf', '.jpg', '.png']}
          maxBytes={1024}
          value={null}
          onValueChange={onValueChange}
          onReject={onReject}
        />
      </Field>
    );
    const input = screen.getByLabelText('Payment confirmation') as HTMLInputElement;
    await userEvent.upload(input, new File(['x'], 'notes.exe'), { applyAccept: false });
    expect(onReject).toHaveBeenLastCalledWith('Choose a PDF, JPG, PNG file.');
    await userEvent.upload(input, new File([new Uint8Array(2048)], 'receipt.pdf'));
    expect(onReject).toHaveBeenLastCalledWith('The file is 2 KB. The limit is 1 KB.');
    await userEvent.upload(input, new File(['%PDF-'], 'receipt.pdf'));
    expect(onValueChange).toHaveBeenCalledWith(expect.objectContaining({ name: 'receipt.pdf' }));
  });
});

describe('DataTable', () => {
  const rows = [
    { id: '1', payer: 'Amani', amount: 'KES 2,000' },
    { id: '2', payer: 'Wanjiru', amount: 'KES 1,500' },
  ];
  const columns = [
    { key: 'payer', header: 'Payer', cell: (r: (typeof rows)[number]) => r.payer, sortable: true },
    {
      key: 'amount',
      header: 'Amount',
      cell: (r: (typeof rows)[number]) => r.amount,
      align: 'end' as const,
    },
  ];

  it('exposes sort state and requests server sorting', async () => {
    const onSortChange = vi.fn();
    const { container } = render(
      <DataTable
        caption="Payments"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        sort={{ by: 'payer', direction: 'asc' }}
        onSortChange={onSortChange}
      />
    );
    expect(screen.getByRole('table', { name: 'Payments' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Payer/ })).toHaveAttribute(
      'aria-sort',
      'ascending'
    );
    await userEvent.click(screen.getByRole('button', { name: /Payer/ }));
    expect(onSortChange).toHaveBeenCalledWith({ by: 'payer', direction: 'desc' });
    await expectNoA11yViolations(container);
  });

  it('shows designed empty and error states', () => {
    const { rerender } = render(
      <DataTable caption="Payments" columns={columns} rows={[]} rowKey={(r) => r.id} />
    );
    expect(screen.getByRole('heading', { name: 'Nothing to show yet' })).toBeInTheDocument();
    rerender(
      <DataTable
        caption="Payments"
        columns={columns}
        rows={undefined}
        rowKey={(r) => r.id}
        error={
          new ApiError({
            status: 0,
            code: 'network.unreachable',
            message: "We couldn't reach Phronesis.",
          })
        }
      />
    );
    expect(screen.getByRole('heading', { name: "You're offline" })).toBeInTheDocument();
  });
});

describe('feedback and navigation', () => {
  it('error state shows a retry and the trace reference', async () => {
    const onRetry = vi.fn();
    render(
      <ErrorState
        error={
          new ApiError({
            status: 500,
            code: 'server.unexpected',
            message: 'Something went wrong on our side.',
            traceId: 'abc123def456',
          })
        }
        onRetry={onRetry}
      />
    );
    expect(screen.getByText('abc123def456')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders status, alerts, progress, breadcrumbs, stepper and pagination accessibly', async () => {
    const onPageChange = vi.fn();
    const { container } = render(
      <div>
        <StatusPill tone="warning">Awaiting confirmation</StatusPill>
        <Alert tone="danger" title="Payment rejected">
          The M-PESA code was not found.
        </Alert>
        <ProgressBar label="Mathematics, Grade 8" value={40} />
        <Breadcrumbs items={[{ label: 'Staff', href: '/staff' }, { label: 'Payments' }]} />
        <Stepper steps={['Details', 'Documents', 'Review']} current={1} />
        <Pagination page={2} totalPages={5} totalItems={93} onPageChange={onPageChange} />
      </div>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Payment rejected');
    expect(screen.getByRole('progressbar', { name: 'Mathematics, Grade 8' })).toHaveAttribute(
      'aria-valuenow',
      '40'
    );
    expect(screen.getByText('Payments')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText(/Documents/).closest('li')).toHaveAttribute('aria-current', 'step');
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
    await expectNoA11yViolations(container);
  });
});

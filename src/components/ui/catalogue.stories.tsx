import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import {
  BookOpen,
  CreditCard,
  Download,
  LayoutDashboard,
  Plus,
  Settings,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { AppShell, PageHeader } from '@/components/layout/app-shell';
import { PublicShell } from '@/components/layout/public-shell';
import { SessionProvider } from '@/lib/session/session-provider';
import { formatDateTime, formatKes } from '@/lib/format';
import { ApiError } from '@/lib/api/errors';
import { Button, IconButton } from './button';
import { Checkbox, RadioGroup, Switch } from './choice';
import { Combobox } from './combobox';
import { DatePicker } from './date-picker';
import { ConfirmDialog, Dialog, DialogContent, DialogTrigger, DrawerContent } from './dialog';
import {
  Alert,
  Avatar,
  Badge,
  Card,
  CardBody,
  CardHeader,
  ProgressBar,
  Skeleton,
  StatusPill,
} from './display';
import { Field } from './field';
import { FileUpload } from './file-upload';
import { Input, Textarea } from './input';
import { TextLink } from './link';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
} from './menu';
import { Breadcrumbs, Pagination, Stepper } from './navigation';
import { Select } from './select';
import { EmptyState, ErrorState, NoPermission } from './states';
import { DataTable, type SortState } from './table';

const meta: Meta = { title: 'Design system/Catalogue' };
export default meta;
type Story = StoryObj;

export const Colours: Story = {
  render: () => {
    const swatches = [
      ['crimson', 'bg-crimson'],
      ['crimson-deep', 'bg-crimson-deep'],
      ['crimson-soft', 'bg-crimson-soft'],
      ['gold (ornament)', 'bg-gold'],
      ['gold-text', 'bg-gold-text'],
      ['gold-soft', 'bg-gold-soft'],
      ['ink', 'bg-ink'],
      ['ink-2', 'bg-ink-2'],
      ['ink-3', 'bg-ink-3'],
      ['paper', 'bg-paper'],
      ['parchment', 'bg-parchment'],
      ['parchment-2', 'bg-parchment-2'],
      ['line', 'bg-line'],
      ['success', 'bg-success'],
      ['warning', 'bg-warning'],
      ['danger', 'bg-danger'],
      ['info', 'bg-info'],
    ] as const;
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {swatches.map(([name, cls]) => (
          <div key={name} className="flex flex-col gap-2">
            <div className={`${cls} border-line h-16 rounded-md border`} />
            <span className="text-body-s text-ink-2 font-mono">{name}</span>
          </div>
        ))}
      </div>
    );
  },
};

export const Typography: Story = {
  render: () => (
    <div className="flex max-w-3xl flex-col gap-4">
      <p className="eyebrow">Eyebrow · Cinzel</p>
      <h1 className="font-heading text-display-xl text-ink font-semibold">
        Practical wisdom for every learner
      </h1>
      <h1 className="font-heading text-h1 text-ink font-semibold">Page title · EB Garamond</h1>
      <h2 className="font-heading text-h2 text-ink">Section title</h2>
      <h3 className="text-h3 text-ink font-bold">Card title · Source Sans 3</h3>
      <div className="gold-rule" />
      <p className="text-body-l text-ink reading-width">
        Body large for reading content. Learners study on low-cost phones over mobile data, so text
        is set at comfortable sizes with generous line height and a reading width of about seventy
        characters.
      </p>
      <p className="text-body text-ink-2">
        Body for interface text. {formatKes(2000)} · {formatDateTime('2026-11-24T13:00:00Z')}
      </p>
      <p className="text-caption text-ink-3">Caption and helper text</p>
      <p className="text-body-s font-mono">M-PESA code: SK4AB12CD9 · Invoice INV-2026-000123</p>
    </div>
  ),
};

export const Actions: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button>Submit payment</Button>
        <Button variant="secondary">Save draft</Button>
        <Button variant="tertiary">Cancel</Button>
        <Button variant="neutral" leadingIcon={<Download aria-hidden="true" />}>
          Download receipt
        </Button>
        <Button variant="destructive" leadingIcon={<Trash2 aria-hidden="true" />}>
          Remove
        </Button>
        <Button loading>Uploading</Button>
        <Button disabled>Disabled</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm">Small</Button>
        <Button size="md">Medium</Button>
        <Button size="lg">Large</Button>
        <IconButton label="Add" icon={<Plus />} variant="secondary" />
        <TextLink href="/">Text link</TextLink>
        <TextLink href="https://www.knec.ac.ke" external>
          External link
        </TextLink>
      </div>
    </div>
  ),
};

export const Forms: Story = {
  render: function Render() {
    const [file, setFile] = useState<File | null>(null);
    const [fileError, setFileError] = useState<string | null>(null);
    const [date, setDate] = useState<Date | null>(null);
    const [school, setSchool] = useState<string | null>(null);
    return (
      <form className="grid max-w-3xl gap-5 md:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
        <Field label="Full name" required>
          <Input autoComplete="name" />
        </Field>
        <Field
          label="M-PESA code"
          hint="10 characters, from your confirmation SMS"
          error="Enter the code exactly as it appears"
        >
          <Input className="font-mono uppercase" />
        </Field>
        <Field label="Amount paid" required>
          <Input leading="KES" inputMode="decimal" />
        </Field>
        <Field label="Grade">
          <Select
            options={[7, 8, 9, 10, 11, 12].map((g) => ({ value: String(g), label: `Grade ${g}` }))}
            placeholder="Choose a grade"
          />
        </Field>
        <Field label="School">
          <Combobox
            value={school}
            onValueChange={setSchool}
            placeholder="Search for a school"
            options={[
              { value: 'a', label: 'Alliance High School', keywords: ['Kiambu'] },
              { value: 'b', label: 'Kenya High School', keywords: ['Nairobi'] },
              { value: 'c', label: 'Moi Forces Academy', keywords: ['Nairobi'] },
            ]}
          />
        </Field>
        <Field label="Preferred class date">
          <DatePicker value={date} onValueChange={setDate} disabled={{ before: new Date() }} />
        </Field>
        <Field label="Message" optionalText="optional" className="md:col-span-2">
          <Textarea />
        </Field>
        <Field label="Payment confirmation" error={fileError} className="md:col-span-2">
          <FileUpload
            accept={['.pdf', '.jpg', '.png']}
            maxBytes={5 * 1024 * 1024}
            value={file}
            onValueChange={(f) => {
              setFile(f);
              setFileError(null);
            }}
            onReject={setFileError}
          />
        </Field>
        <div className="md:col-span-2">
          <Checkbox
            label="I confirm the details are correct"
            description="Finance checks every payment before access is granted."
          />
          <RadioGroup
            aria-label="Plan"
            defaultValue="term"
            options={[
              { value: 'month', label: 'Monthly', description: formatKes(1500) },
              { value: 'term', label: 'Termly', description: formatKes(4000) },
            ]}
          />
          <Switch label="Class reminders by email" defaultChecked />
        </div>
      </form>
    );
  },
};

export const Feedback: Story = {
  render: () => (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        <StatusPill tone="warning">Awaiting confirmation</StatusPill>
        <StatusPill tone="success">Confirmed</StatusPill>
        <StatusPill tone="danger">Rejected</StatusPill>
        <StatusPill tone="info">Under review</StatusPill>
        <StatusPill tone="neutral">Draft</StatusPill>
        <Badge tone="gold">Top of class</Badge>
        <Badge tone="brand">New</Badge>
      </div>
      <Alert tone="info" title="Payments are confirmed within 4 working hours">
        You will get an email as soon as finance confirms your payment.
      </Alert>
      <Alert tone="success" title="Payment confirmed" />
      <Alert
        tone="warning"
        title="Your plan ends in 3 days"
        action={
          <Button size="sm" variant="secondary">
            Renew
          </Button>
        }
      />
      <Alert tone="danger" title="We couldn't find that M-PESA code">
        Check the code in your confirmation SMS and try again.
      </Alert>
      <ProgressBar label="Mathematics, Grade 8" value={64} />
      <ProgressBar label="Course completion" value={100} tone="success" />
      <div className="flex items-center gap-3">
        <Avatar name="Amani Otieno" />
        <Avatar name="Wanjiru Kamau" size="lg" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </div>
    </div>
  ),
};

export const States: Story = {
  render: () => (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card>
        <EmptyState title="No payments yet" action={<Button>Make a payment</Button>}>
          When you pay through the Paybill, your payment appears here.
        </EmptyState>
      </Card>
      <Card>
        <ErrorState
          error={
            new ApiError({
              status: 500,
              code: 'server.unexpected',
              message: 'Something went wrong on our side. Please try again.',
              traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
            })
          }
          onRetry={() => {}}
        />
      </Card>
      <Card>
        <NoPermission />
      </Card>
    </div>
  ),
};

interface PaymentRow {
  id: string;
  payer: string;
  code: string;
  amount: number;
  submitted: string;
  status: 'awaiting' | 'confirmed' | 'rejected';
}

const payments: PaymentRow[] = [
  {
    id: '1',
    payer: 'Amani Otieno',
    code: 'SK4AB12CD9',
    amount: 4000,
    submitted: '2026-11-20T06:12:00Z',
    status: 'awaiting',
  },
  {
    id: '2',
    payer: 'Wanjiru Kamau',
    code: 'SK3ZX98QW1',
    amount: 1500,
    submitted: '2026-11-19T15:40:00Z',
    status: 'confirmed',
  },
  {
    id: '3',
    payer: 'Brian Mwangi',
    code: 'SK2LM45TY7',
    amount: 12000,
    submitted: '2026-11-19T09:05:00Z',
    status: 'rejected',
  },
];

const statusPill = {
  awaiting: ['warning', 'Awaiting confirmation'],
  confirmed: ['success', 'Confirmed'],
  rejected: ['danger', 'Rejected'],
} as const;

export const DataTableAndPagination: Story = {
  render: function Render() {
    const [sort, setSort] = useState<SortState>({ by: 'submitted', direction: 'desc' });
    const [page, setPage] = useState(1);
    return (
      <DataTable<PaymentRow>
        caption="Payments awaiting confirmation"
        captionHidden={false}
        rows={payments}
        rowKey={(r) => r.id}
        sort={sort}
        onSortChange={setSort}
        columns={[
          { key: 'payer', header: 'Payer', cell: (r) => r.payer, sortable: true },
          {
            key: 'code',
            header: 'M-PESA code',
            cell: (r) => <span className="font-mono">{r.code}</span>,
          },
          {
            key: 'amount',
            header: 'Amount',
            cell: (r) => formatKes(r.amount),
            align: 'end',
            sortable: true,
          },
          {
            key: 'submitted',
            header: 'Submitted',
            cell: (r) => formatDateTime(r.submitted),
            sortable: true,
          },
          {
            key: 'status',
            header: 'Status',
            cell: (r) => (
              <StatusPill tone={statusPill[r.status][0]}>{statusPill[r.status][1]}</StatusPill>
            ),
          },
        ]}
        footer={
          <Pagination
            page={page}
            totalPages={7}
            totalItems={64}
            onPageChange={setPage}
            itemLabel="payments"
          />
        }
      />
    );
  },
};

export const TableLoading: Story = {
  render: () => (
    <DataTable<PaymentRow>
      caption="Payments"
      rows={undefined}
      loading
      rowKey={(r) => r.id}
      columns={[
        { key: 'payer', header: 'Payer', cell: (r) => r.payer },
        { key: 'amount', header: 'Amount', cell: (r) => formatKes(r.amount) },
        { key: 'status', header: 'Status', cell: (r) => r.status },
      ]}
    />
  ),
};

export const OverlaysAndNavigation: Story = {
  render: function Render() {
    const [confirm, setConfirm] = useState(false);
    return (
      <div className="flex max-w-3xl flex-col gap-8">
        <Breadcrumbs
          items={[
            { label: 'Staff', href: '/staff' },
            { label: 'Payments', href: '/staff/payments' },
            { label: 'SK4AB12CD9' },
          ]}
        />
        <Stepper
          steps={['Personal details', 'Qualifications', 'Documents', 'Review']}
          current={2}
        />
        <Tabs defaultValue="details">
          <TabsList>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
          </TabsList>
          <TabsContent value="details">Payment details appear here.</TabsContent>
          <TabsContent value="history">Every change is recorded in the audit trail.</TabsContent>
          <TabsContent value="documents">Uploaded confirmations.</TabsContent>
        </Tabs>
        <div className="flex flex-wrap gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary">Open dialog</Button>
            </DialogTrigger>
            <DialogContent
              title="Payment details"
              description="Submitted Thu 20 Nov 2026, 9:12 am EAT"
              footer={<Button>Confirm payment</Button>}
            >
              <p className="text-ink-2">
                Amount {formatKes(4000)}, M-PESA code <span className="font-mono">SK4AB12CD9</span>.
              </p>
            </DialogContent>
          </Dialog>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="neutral">Open drawer</Button>
            </DialogTrigger>
            <DrawerContent title="Filters">
              <p className="text-ink-2">Filter controls go here.</p>
            </DrawerContent>
          </Dialog>
          <Button variant="destructive" onClick={() => setConfirm(true)}>
            Reject payment
          </Button>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title="Reject this payment?"
            description="The payer will be asked to check the M-PESA code and submit again."
            confirmLabel="Reject payment"
            tone="destructive"
            onConfirm={() => new Promise((resolve) => setTimeout(resolve, 800))}
          />
          <Menu>
            <MenuTrigger asChild>
              <Button variant="neutral">Actions</Button>
            </MenuTrigger>
            <MenuContent>
              <MenuItem icon={<Download aria-hidden="true" />}>Download receipt</MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Trash2 aria-hidden="true" />} tone="destructive">
                Remove
              </MenuItem>
            </MenuContent>
          </Menu>
          <Tooltip content="Finance confirms within 4 working hours">
            <Button variant="tertiary">What happens next?</Button>
          </Tooltip>
        </div>
      </div>
    );
  },
};

const staffSections = [
  { items: [{ label: 'Dashboard', href: '/staff', icon: LayoutDashboard }] },
  {
    title: 'Finance',
    items: [
      {
        label: 'Payments',
        href: '/staff/payments',
        icon: CreditCard,
        feature: 'plans',
        permission: 'payments.view',
      },
    ],
  },
  {
    title: 'People',
    items: [{ label: 'Learners', href: '/staff/learners', icon: Users, permission: 'people.view' }],
  },
  {
    title: 'Platform',
    items: [
      {
        label: 'Settings',
        href: '/staff/settings',
        icon: Settings,
        permission: 'admin.feature_flags',
      },
    ],
  },
];

export const StaffConsoleShell: Story = {
  render: () => (
    <SessionProvider
      value={{
        status: 'authenticated',
        session: {
          user: { id: 'u1', displayName: 'Amani Otieno', email: 'amani@phronesishomeschool.com' },
          roles: ['FinanceAdmin'],
          permissions: ['payments.view', 'payments.confirm'],
          surfaces: ['staff', 'account'],
          pendingAgreements: [],
          profilesToComplete: [],
          mfa: { enabled: false, staffAccessNeedsSetUp: false },
        },
      }}
    >
      <AppShell
        surfaceLabel="Staff Console"
        sections={staffSections}
        enabledFeatures={new Set(['plans'])}
        onSignOut={() => {}}
      >
        <PageHeader
          title="Payments"
          description="Confirm Paybill payments against the M-PESA statement."
          breadcrumbs={
            <Breadcrumbs items={[{ label: 'Staff', href: '/staff' }, { label: 'Payments' }]} />
          }
          actions={
            <Button variant="secondary" leadingIcon={<Download aria-hidden="true" />}>
              Export
            </Button>
          }
        />
        <Card>
          <CardHeader title="Awaiting confirmation" description="Oldest first" />
          <CardBody>
            <p className="text-ink-2">The payments table appears here.</p>
          </CardBody>
        </Card>
      </AppShell>
    </SessionProvider>
  ),
};

export const PublicSiteShell: Story = {
  render: () => (
    <PublicShell
      nav={[
        { label: 'About', href: '/about' },
        { label: 'How it works', href: '/how-it-works' },
        { label: 'Contact', href: '/contact' },
      ]}
      footerLinks={[
        { label: 'Privacy', href: '/privacy' },
        { label: 'Terms', href: '/terms' },
        { label: 'Contact', href: '/contact' },
      ]}
      headerActions={<Button size="sm">Sign in</Button>}
    >
      <section className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-16 sm:px-6">
        <p className="eyebrow">Phronesis Homeschool</p>
        <h1 className="font-heading text-display-l text-ink max-w-2xl font-semibold">
          Structured CBC learning for Grades 7 to 12
        </h1>
        <div className="gold-rule" />
        <p className="text-body-l text-ink-2 max-w-xl">
          Verified teachers, live classes and resources, wherever you study in Kenya.
        </p>
        <div className="flex gap-3">
          <Button size="lg" leadingIcon={<BookOpen aria-hidden="true" />}>
            Start learning
          </Button>
        </div>
      </section>
    </PublicShell>
  ),
};

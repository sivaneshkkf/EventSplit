import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Avatar } from '@/components/common/Avatar'
import { Button } from '@/components/common/Button'
import { StatusBadge } from '@/components/common/StatusBadge'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorMessage } from '@/components/feedback/ErrorMessage'
import { PasswordField } from '@/components/forms/PasswordField'
import { SelectField } from '@/components/forms/SelectField'
import { TextField } from '@/components/forms/TextField'
import { ConfirmDialog } from '@/components/modals/ConfirmDialog'
import { Modal } from '@/components/modals/Modal'
import { DataTable } from '@/components/tables/DataTable'
import { FilterBar } from '@/components/forms/FilterBar'

describe('Button', () => {
  it('is disabled and busy while loading, so it cannot be double-submitted', async () => {
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('form controls', () => {
  it('TextField links its label and shows the error next to the field', () => {
    render(<TextField label="Email" error="Enter a valid email address." />)
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Enter a valid email address.')
  })

  it('TextField shows the hint when there is no error', () => {
    render(<TextField label="Phone" hint="Optional." />)
    expect(screen.getByLabelText('Phone')).toHaveAccessibleDescription('Optional.')
  })

  it('PasswordField toggles visibility', async () => {
    render(<PasswordField label="Password" />)
    const input = screen.getByLabelText('Password')
    expect(input).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(input).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('SelectField renders its options and placeholder', () => {
    render(
      <SelectField
        label="Status"
        placeholder="All statuses"
        options={[
          { value: 'active', label: 'Active' },
          { value: 'completed', label: 'Completed' },
        ]}
      />,
    )
    const select = screen.getByLabelText('Status')
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['All statuses', 'Active', 'Completed'])
  })
})

describe('display components', () => {
  it('StatusBadge shows a text label, not just a colour', () => {
    render(<StatusBadge kind="expense" status="pending" />)
    expect(screen.getByText('Pending')).toBeInTheDocument()
  })

  it('StatusBadge labels roles', () => {
    render(<StatusBadge kind="role" status="organizer" />)
    expect(screen.getByText('Organizer')).toBeInTheDocument()
  })

  it('Avatar falls back to initials', () => {
    render(<Avatar name="Arun Kumar" />)
    expect(screen.getByRole('img', { name: 'Arun Kumar' })).toHaveTextContent('AK')
  })

  it('EmptyState renders title, description and action', () => {
    render(
      <EmptyState
        title="No expenses yet"
        description="Add the first one."
        action={<button type="button">Add</button>}
      />,
    )
    expect(screen.getByRole('heading', { name: 'No expenses yet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })

  it('ErrorMessage is announced and offers a retry', async () => {
    const onRetry = vi.fn()
    render(<ErrorMessage error={{ code: '42501' }} onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/permission/i)
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})

describe('Modal and ConfirmDialog', () => {
  it('Modal renders content only while open and closes from its button', async () => {
    const onClose = vi.fn()
    const { rerender } = render(
      <Modal open={false} onClose={onClose} title="More">
        <p>Sheet content</p>
      </Modal>,
    )
    expect(screen.queryByText('Sheet content')).not.toBeInTheDocument()
    rerender(
      <Modal open onClose={onClose} title="More">
        <p>Sheet content</p>
      </Modal>,
    )
    expect(screen.getByText('Sheet content')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('ConfirmDialog confirms, and locks itself while pending', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    const { rerender } = render(
      <ConfirmDialog
        open
        title="Void expense?"
        message="This cannot be undone."
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onConfirm).toHaveBeenCalledOnce()

    rerender(
      <ConfirmDialog
        open
        pending
        title="Void expense?"
        message="This cannot be undone."
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
  })
})

describe('DataTable', () => {
  const columns = [
    { key: 'name', header: 'Name' },
    { key: 'amount', header: 'Amount', align: 'right', render: (row) => `₹${row.amount}` },
  ]

  it('renders one table at every size, with no card copy of the rows', () => {
    render(<DataTable caption="expenses" columns={columns} rows={[{ id: 1, name: 'Fuel', amount: '500.00' }]} />)
    const table = screen.getByRole('table', { name: 'expenses' })
    expect(within(table).getByRole('columnheader', { name: 'Amount' })).toBeInTheDocument()
    expect(within(table).getByRole('cell', { name: '₹500.00' })).toHaveClass('text-right', 'tabular-nums')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('drops less important columns when the table is narrow, and can show a column only then', () => {
    render(
      <DataTable
        caption="expenses"
        columns={[
          ...columns,
          { key: 'note', header: 'Note', hideBelow: 'md' },
          { key: 'short', header: 'Short', hideFrom: 'sm' },
        ]}
        rows={[{ id: 1, name: 'Fuel', amount: '500.00', note: 'Full tank', short: 'F' }]}
      />,
    )
    expect(screen.getByRole('columnheader', { name: 'Note' })).toHaveClass('hidden', '@lg:table-cell')
    expect(screen.getByRole('cell', { name: 'Full tank' })).toHaveClass('hidden', '@lg:table-cell')
    expect(screen.getByRole('cell', { name: 'F' })).toHaveClass('@sm:hidden')
  })

  it('shows the empty state when there are no rows', () => {
    render(<DataTable columns={columns} rows={[]} empty={{ title: 'No expenses yet' }} />)
    expect(screen.getByText('No expenses yet')).toBeInTheDocument()
  })

  it('shows loading and error states', () => {
    const { rerender } = render(<DataTable caption="expenses" columns={columns} rows={[]} loading />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading expenses')
    rerender(
      <DataTable caption="expenses" columns={columns} rows={[]} error={{ message: 'TypeError: Failed to fetch' }} />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/can't reach the server/i)
  })
})

describe('FilterBar', () => {
  it('keeps the filters folded away until the Filters button is pressed', async () => {
    const user = userEvent.setup()
    const onClear = vi.fn()
    const { rerender } = render(
      <FilterBar search={<input aria-label="Search" />} activeCount={0} onClear={onClear}>
        <label>
          Status <select aria-label="Status" />
        </label>
      </FilterBar>,
    )
    const button = screen.getByRole('button', { name: 'Filters' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeVisible()
    expect(screen.queryByRole('combobox', { name: 'Status' })).not.toBeInTheDocument()
    await user.click(button)
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()

    rerender(
      <FilterBar search={<input aria-label="Search" />} activeCount={2} onClear={onClear}>
        <select aria-label="Status" />
      </FilterBar>,
    )
    expect(screen.getByRole('button', { name: 'Filters (2 on)' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(onClear).toHaveBeenCalled()
  })

  it('starts open when filters are already on, and shows no button without filters', () => {
    const { unmount } = render(
      <FilterBar activeCount={1}>
        <select aria-label="Status" />
      </FilterBar>,
    )
    expect(screen.getByRole('button', { name: 'Filters (1 on)' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeInTheDocument()
    unmount()
    render(<FilterBar search={<input aria-label="Search" />}>{false}</FilterBar>)
    expect(screen.queryByRole('button', { name: /Filters/ })).not.toBeInTheDocument()
  })
})

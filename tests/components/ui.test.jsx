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

  it('renders a table plus mobile cards for the same rows', () => {
    render(<DataTable caption="expenses" columns={columns} rows={[{ id: 1, name: 'Fuel', amount: '500.00' }]} />)
    const table = screen.getByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Amount' })).toBeInTheDocument()
    expect(within(table).getByRole('cell', { name: '₹500.00' })).toHaveClass('text-right', 'tabular-nums')
    expect(screen.getByRole('list', { name: 'expenses' })).toHaveTextContent('Fuel')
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

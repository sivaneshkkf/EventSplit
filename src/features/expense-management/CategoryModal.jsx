import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { TextField } from '@/components/forms/TextField'
import { Modal } from '@/components/modals/Modal'
import { useAuth } from '@/hooks/useAuth'
import { useCreateCategory, useDeleteCategory } from '@/hooks/useExpenses'
import { getErrorMessage } from '@/utils/errors'
import { CategoryIcon } from './CategoryIcon'

/**
 * Custom categories (spec §6.2): yours, usable in any of your events. Adding a
 * name that already exists (yours or a default) just selects that one.
 */
export function CategoryModal({ open, onClose, categories, onCreated }) {
  const { user } = useAuth()
  const [name, setName] = useState('')
  const [error, setError] = useState(null)
  const create = useCreateCategory()
  const remove = useDeleteCategory()
  const mine = (categories ?? []).filter((c) => !c.is_default && c.created_by === user?.id)

  function submit(event) {
    event.preventDefault()
    event.stopPropagation()
    const trimmed = name.trim()
    if (!trimmed) return setError('Enter a name.')
    if (trimmed.length > 60) return setError('Use 60 characters or fewer.')
    setError(null)
    create.mutate(trimmed, {
      onSuccess: (category) => {
        setName('')
        onCreated?.(category)
        onClose()
      },
      onError: (e) => setError(getErrorMessage(e)),
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Categories"
      description="Add your own category. You can use it in any of your events."
    >
      <form onSubmit={submit} className="flex items-start gap-2" noValidate>
        <TextField
          label="New category"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={error}
          maxLength={60}
          placeholder="Snacks"
          autoComplete="off"
          className="min-w-0 flex-1"
        />
        <Button type="submit" loading={create.isPending} className="mt-7">
          Add
        </Button>
      </form>
      {mine.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 text-sm font-semibold text-ink">Your categories</h3>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {mine.map((category) => (
              <li key={category.id} className="flex items-center gap-3 px-3 py-2">
                <CategoryIcon icon={category.icon} className="size-8" />
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{category.name}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Trash2}
                  aria-label={`Delete ${category.name}`}
                  loading={remove.isPending && remove.variables === category.id}
                  onClick={() =>
                    remove.mutate(category.id, {
                      onSuccess: () => toast.success(`${category.name} deleted.`),
                      onError: (e) => toast.error(getErrorMessage(e)),
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { db } from '@/db/indexedDB'
import { queueExpense } from '@/features/offline/expenseQueue'
import { isNetworkError } from '@/utils/errors'
import { useAuth } from './useAuth'
import { notifyDraftsChanged } from './useOfflineExpenses'
import { isOffline } from './useOnlineStatus'
import {
  approveExpense,
  createCategory,
  createExpense,
  deleteCategory,
  getExpense,
  getReceiptUrls,
  listCategories,
  listExpenses,
  rejectExpense,
  removeReceipt,
  updateExpense,
  uploadReceipts,
  voidExpense,
} from '@/services/expense.service'
import { RECEIPT_URL_TTL_SECONDS } from '@/config/constants'
import { queryKeys } from './queryKeys'

export function useCategories() {
  return useQuery({ queryKey: queryKeys.categories(), queryFn: listCategories, staleTime: 5 * 60 * 1000 })
}

export function useCreateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name) => createCategory(name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.categories() }),
  })
}

export function useDeleteCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (categoryId) => deleteCategory(categoryId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.categories() }),
  })
}

export function useExpenses(eventId) {
  return useQuery({
    queryKey: queryKeys.expenses(eventId),
    queryFn: () => listExpenses(eventId),
    enabled: Boolean(eventId),
  })
}

export function useExpense(eventId, expenseId) {
  return useQuery({
    queryKey: queryKeys.expense(eventId, expenseId),
    queryFn: () => getExpense(eventId, expenseId),
    enabled: Boolean(eventId && expenseId),
    retry: (count, error) => error?.code !== 'NOT_FOUND' && count < 2,
  })
}

/** Signed receipt URLs, refreshed before they expire. */
export function useReceiptUrls(paths) {
  const list = (paths ?? []).filter(Boolean)
  return useQuery({
    queryKey: queryKeys.receiptUrls(list),
    queryFn: () => getReceiptUrls(list),
    enabled: list.length > 0,
    staleTime: (RECEIPT_URL_TTL_SECONDS - 60) * 1000,
    refetchInterval: (RECEIPT_URL_TTL_SECONDS - 60) * 1000,
  })
}

/**
 * Expense changes move the list, the details, the event summary and the
 * activity feed: all of them live under ['events', ...].
 */
function useExpenseMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Run even offline: creating saves to the device, everything else fails with a clear message.
    networkMode: 'always',
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['events'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.categories() }),
      ]),
  })
}

/**
 * Saves the expense, then uploads its receipts. Receipt failures don't undo
 * the expense. Offline, or when the request can't reach the server, the
 * expense is kept on this device under the same id and sent later
 * (spec §16.1); the result is then { queued: true }.
 */
export function useCreateExpense(eventId) {
  const { user } = useAuth()
  return useExpenseMutation(async ({ values, expenseId, files = [] }) => {
    const queue = async () => {
      await queueExpense(db.expenseDrafts, { eventId, userId: user.id, expenseId, values, files })
      notifyDraftsChanged()
      return { queued: true, expense: null, failedReceipts: [] }
    }
    if (isOffline()) return queue()
    let expense
    try {
      expense = await createExpense(eventId, values, { expenseId })
    } catch (error) {
      // Same id: if this attempt did reach the server, the sync gets that expense back instead of a second one.
      if (isNetworkError(error) && user) return queue()
      throw error
    }
    const { failed } = files.length ? await uploadReceipts(eventId, expense.id, files) : { failed: [] }
    return { queued: false, expense, failedReceipts: failed }
  })
}

export const useUpdateExpense = (eventId) =>
  useExpenseMutation(async ({ expenseId, version, values, files = [] }) => {
    const expense = await updateExpense(expenseId, version, values)
    const { failed } = files.length ? await uploadReceipts(eventId, expenseId, files) : { failed: [] }
    return { expense, failedReceipts: failed }
  })

/**
 * Saves several expenses one after another ([{ expense, values }]), each with
 * the version it was shown with. One that fails doesn't stop the rest:
 * returns { saved, failed: [{ expense, error }] }.
 */
export const useAddPeopleToExpenses = () =>
  useExpenseMutation(async (updates) => {
    const failed = []
    for (const { expense, values } of updates) {
      try {
        await updateExpense(expense.id, expense.version, values)
      } catch (error) {
        failed.push({ expense, error })
      }
    }
    return { saved: updates.length - failed.length, failed }
  })

export const useApproveExpense = () =>
  useExpenseMutation(({ expenseId, version, comments }) => approveExpense(expenseId, version, comments))
export const useRejectExpense = () =>
  useExpenseMutation(({ expenseId, version, reason }) => rejectExpense(expenseId, version, reason))
export const useVoidExpense = () => useExpenseMutation(({ expenseId, reason }) => voidExpense(expenseId, reason))
export const useAddReceipts = (eventId) =>
  useExpenseMutation(({ expenseId, files }) => uploadReceipts(eventId, expenseId, files))
export const useRemoveReceipt = () => useExpenseMutation((attachmentId) => removeReceipt(attachmentId))

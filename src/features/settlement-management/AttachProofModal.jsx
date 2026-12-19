import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/Button'
import { Modal } from '@/components/modals/Modal'
import { useAttachProof } from '@/hooks/useSettlements'
import { getErrorMessage } from '@/utils/errors'
import { ProofPicker } from './ProofPicker'

/** Add proof to a pending payment after recording it. Mount only while open. */
export function AttachProofModal({ eventId, settlement, summary, onClose }) {
  const [file, setFile] = useState(null)
  const attach = useAttachProof(eventId)

  function upload() {
    attach.mutate(
      { settlementId: settlement.id, file },
      {
        onSuccess: () => {
          toast.success('Proof attached.')
          onClose()
        },
        onError: (error) => toast.error(getErrorMessage(error, 'Couldn’t attach the proof.')),
      },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Attach proof of payment"
      description={`${summary}. A screenshot of the UPI or bank transfer helps the receiver confirm it.`}
      size="sm"
      dismissible={!attach.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={attach.isPending} fullWidth className="sm:w-auto">
            Cancel
          </Button>
          <Button onClick={upload} disabled={!file} loading={attach.isPending} fullWidth className="sm:w-auto">
            Attach
          </Button>
        </>
      }
    >
      <ProofPicker file={file} onChange={setFile} disabled={attach.isPending} />
    </Modal>
  )
}

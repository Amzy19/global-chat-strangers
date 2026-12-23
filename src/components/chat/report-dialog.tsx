import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { REPORT_REASONS, type ReportReason } from '@/lib/chat-types'

export function ReportDialog({
  alias,
  open,
  onOpenChange,
  onReport,
}: {
  alias: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onReport: (reason: ReportReason) => Promise<void>
}) {
  const [reason, setReason] = useState<ReportReason | ''>('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!reason) return
    setBusy(true)
    setError(null)
    try {
      await onReport(reason)
      onOpenChange(false)
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            Report {alias}
          </DialogTitle>
          <DialogDescription className="text-base">
            This ends the chat and keeps a copy of it for review. You won’t be
            matched with this session again.
          </DialogDescription>
        </DialogHeader>
        <RadioGroup
          value={reason}
          onValueChange={(value) => setReason(value as ReportReason)}
          aria-label="Reason"
          className="gap-0"
        >
          {Object.entries(REPORT_REASONS).map(([value, label]) => (
            <Label
              key={value}
              htmlFor={`reason-${value}`}
              className="flex min-h-11 items-center gap-3 text-base font-normal"
            >
              <RadioGroupItem
                id={`reason-${value}`}
                value={value}
                className="size-5"
              />
              {label}
            </Label>
          ))}
        </RadioGroup>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <Button
          variant="destructive"
          disabled={!reason || busy}
          onClick={submit}
          className="h-12 text-base"
        >
          {busy ? 'Sending…' : 'Report and end chat'}
        </Button>
      </DialogContent>
    </Dialog>
  )
}

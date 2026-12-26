import React from 'react'
import { Modal } from '@mantine/core'
import { MdOpenInNew, MdReceiptLong } from 'react-icons/md'

/** The bank-transfer slip a guest uploaded: thumbnail, click for full size, link to the original */
export default function PaymentSlip({ url, title = 'Payment slip' }: { url?: string | null; title?: string }) {
    const [open, setOpen] = React.useState(false)

    if (!url) return (
        <div className="space-y-1">
            <div className="text-sm font-semibold text-zinc-900">{title}</div>
            <div className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-zinc-500">
                <MdReceiptLong className="size-4" /> Not uploaded yet
            </div>
        </div>
    )

    const isPdf = /\.pdf($|\?)/i.test(url)
    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-zinc-900">{title}</div>
                <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline underline-offset-2">
                    Open original <MdOpenInNew className="size-3.5" />
                </a>
            </div>
            {isPdf ? (
                <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm text-zinc-700 hover:bg-slate-50">
                    <MdReceiptLong className="size-5" /> View PDF slip
                </a>
            ) : (
                <button type="button" onClick={() => setOpen(true)} className="block w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 cursor-zoom-in" aria-label="View payment slip full size">
                    <img src={url} alt={title} loading="lazy" className="h-56 w-full object-contain" />
                </button>
            )}
            <Modal opened={open} onClose={() => setOpen(false)} title={title} size="xl" centered zIndex={1000}>
                <img src={url} alt={title} className="w-full h-auto max-h-[80dvh] object-contain" />
            </Modal>
        </div>
    )
}

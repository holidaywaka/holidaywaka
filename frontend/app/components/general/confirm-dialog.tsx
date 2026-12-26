import React from 'react'
import { Modal } from '@mantine/core'

/**
 * In-app replacement for window.confirm (the platform never uses native alert/confirm/prompt dialogs).
 *
 *   if (!(await confirmAction({ message: 'Delete this voucher?', tone: 'danger' }))) return
 *
 * <ConfirmHost /> is mounted once in root.tsx; confirmAction can be called from anywhere, components or not.
 */
export type ConfirmOptions = {
    title?: string
    message: React.ReactNode
    confirmLabel?: string
    cancelLabel?: string
    /** danger = destructive action (red button) */
    tone?: 'primary' | 'danger'
}

type Request = ConfirmOptions & { resolve: (ok: boolean) => void }

let open: ((request: Request) => void) | null = null

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => {
        // Host not mounted (should not happen): refuse rather than fall back to a native dialog
        if (!open) return resolve(false)
        open({ ...options, resolve })
    })
}

export function ConfirmHost() {
    const [request, setRequest] = React.useState<Request | null>(null)

    React.useEffect(() => {
        open = (next) => setRequest((current) => {
            current?.resolve(false)
            return next
        })
        return () => { open = null }
    }, [])

    const answer = (ok: boolean) => {
        request?.resolve(ok)
        setRequest(null)
    }

    const danger = request?.tone === 'danger'
    return (
        <Modal
            opened={Boolean(request)}
            onClose={() => answer(false)}
            withCloseButton={false}
            centered
            radius="lg"
            size="md"
            zIndex={1000}
            overlayProps={{ backgroundOpacity: 0.45, blur: 2 }}
        >
            {request && (
                <div className="space-y-4 p-1">
                    <div className="space-y-1.5">
                        <div className="text-lg font-bold text-zinc-900">{request.title ?? 'Please confirm'}</div>
                        <div className="text-sm text-zinc-600 leading-relaxed">{request.message}</div>
                    </div>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => answer(false)} className="h-10 px-4 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-zinc-700 cursor-pointer hover:bg-slate-50">
                            {request.cancelLabel ?? 'Cancel'}
                        </button>
                        <button type="button" data-autofocus onClick={() => answer(true)} className={`h-10 px-4 rounded-lg text-sm font-semibold text-white cursor-pointer ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-primary hover:bg-primary/90'}`}>
                            {request.confirmLabel ?? 'Continue'}
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    )
}

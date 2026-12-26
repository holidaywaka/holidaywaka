import React from 'react'
import dayjs from 'dayjs'
import { Link } from 'react-router'
import { MdBed, MdCheckCircle, MdDownload, MdErrorOutline, MdEventAvailable, MdEventBusy, MdHourglassTop, MdRestaurant } from 'react-icons/md'
import { createResponse, downloadFile, NewApis } from '~/services/new-apis'
import { formatDeadline, formatMoney, hotelPageLink, plural } from '~/routes/general/hotel-search/hotel-utils'
import type { hotelBookingProps, hotelBookingStatus } from '~/routes/general/hotel-page/types'
import { confirmAction } from '~/components/general/confirm-dialog'

export const STATUS_VIEW: Record<hotelBookingStatus, { label: string; tone: string; icon: React.ComponentType<{ className?: string }>; text: string }> = {
    awaiting_payment: { label: 'Awaiting payment', tone: 'bg-amber-50 border-amber-200 text-amber-900', icon: MdHourglassTop, text: "Your room is reserved for checkout. We'll confirm it with the hotel as soon as your payment is received." },
    payment_declined: { label: 'Payment declined', tone: 'bg-red-50 border-red-200 text-red-900', icon: MdErrorOutline, text: 'Your payment did not go through, so the room was not booked. Please search again and choose another payment method.' },
    booking: { label: 'Confirming with the hotel', tone: 'bg-blue-50 border-blue-200 text-blue-900', icon: MdHourglassTop, text: 'Payment received. We are confirming your room with the hotel; this usually takes under a minute.' },
    confirmed: { label: 'Booking confirmed', tone: 'bg-green-50 border-green-200 text-green-900', icon: MdCheckCircle, text: 'Your booking is confirmed. Download your voucher and show it at check-in with the lead guest\'s passport.' },
    failed: { label: 'Not confirmed', tone: 'bg-red-50 border-red-200 text-red-900', icon: MdErrorOutline, text: 'The hotel could not confirm this room, so you have not been booked. Your payment will be refunded in full. Please search again to choose another room.' },
    needs_attention: { label: 'Under review', tone: 'bg-amber-50 border-amber-200 text-amber-900', icon: MdHourglassTop, text: 'Your payment was received, but the hotel changed its price or availability. Our team is reviewing it and will contact you shortly.' },
    cancelled: { label: 'Cancelled', tone: 'bg-slate-100 border-slate-200 text-zinc-800', icon: MdEventBusy, text: 'This booking has been cancelled. Any refund due will be processed to your original payment method.' },
}

export const PENDING_STATUSES: hotelBookingStatus[] = ['awaiting_payment', 'booking']

/** Status banner, stay, guests and payment of a hotel booking (booking page and "Manage booking") */
type props = {
    data: hotelBookingProps;
    headingLevel?: 'h1' | 'h2';
    /** Called with the updated booking after a sandbox test action */
    onChange?: (booking: hotelBookingProps) => void;
}

/** A new search for the same stay, while the dates are still ahead */
function searchAgainLink(data: hotelBookingProps) {
    const checkin = dayjs(data.checkin)
    if (!checkin.isValid() || checkin.isBefore(dayjs(), 'day')) return '/hotels'
    return hotelPageLink(data.hid, { checkin: checkin.format('YYYY-MM-DD'), checkout: dayjs(data.checkout).format('YYYY-MM-DD'), residency: data.residency, guests: data.guests })
}

export default function HotelBookingDetails({ data, headingLevel = 'h1', onChange }: props) {
    const [downloading, setDownloading] = React.useState(false)
    const [downloadError, setDownloadError] = React.useState('')
    const [testAction, setTestAction] = React.useState<'pay' | 'cancel' | null>(null)

    /** Sandbox test mode only: the server refuses these outside the ETG sandbox */
    async function runTest(action: 'pay' | 'cancel') {
        if (action === 'cancel' && !(await confirmAction({ title: 'Cancel this booking?', message: 'The booking is cancelled with the hotel. Supplier cancellation penalties apply as shown.', confirmLabel: 'Cancel booking', cancelLabel: 'Keep booking', tone: 'danger' }))) return
        setTestAction(action)
        setDownloadError('')
        try {
            const booking = await createResponse({
                endpoint: action === 'pay' ? NewApis.hotels.test_payment : NewApis.hotels.test_cancel,
                method: 'POST',
                data: { reference: data.reference, email: data.contact.email },
            }) as hotelBookingProps
            onChange?.(booking)
        } catch (err) {
            setDownloadError((err as Error).message)
        } finally {
            setTestAction(null)
        }
    }

    async function voucher() {
        setDownloading(true)
        setDownloadError('')
        try {
            await downloadFile(NewApis.hotels.booking_voucher(data.id), `voucher-${data.reference}.pdf`)
        } catch (err) {
            setDownloadError((err as Error).message)
        } finally {
            setDownloading(false)
        }
    }

    const view = STATUS_VIEW[data.status]
    const transaction = data.transaction
    const payment = data.rate?.payment
    const hotelTaxes = (payment?.taxes ?? []).filter((tax) => !tax.included_by_supplier)
    const totalGuests = data.guests.reduce((sum, room) => sum + room.adults + room.children.length, 0)
    const Heading = headingLevel

    return (
        <div className="space-y-4">
            <div className={`rounded-xl border p-4 md:p-5 ${view.tone}`}>
                <div className="flex items-start gap-3">
                    <view.icon className={`shrink-0 size-7 ${PENDING_STATUSES.includes(data.status) ? 'animate-pulse' : ''}`} />
                    <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold uppercase tracking-wide">{view.label}</div>
                        <Heading className="text-xl md:text-2xl font-bold">{data.hotel_name}</Heading>
                        <p className="mt-1 text-sm">{data.status === 'failed' && data.failure_reason ? `${view.text} (${data.failure_reason})` : view.text}</p>
                        <div className="mt-2 text-sm">Booking reference <span className="font-bold">{data.reference}</span>{data.hotel_confirmation_number && <> · Hotel confirmation <span className="font-bold">{data.hotel_confirmation_number}</span></>}</div>
                    </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                    {data.has_voucher && (
                        <button type="button" onClick={voucher} disabled={downloading} className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-primary text-white font-semibold cursor-pointer disabled:opacity-60">
                            <MdDownload /> {downloading ? 'Preparing voucher...' : 'Download voucher'}
                        </button>
                    )}
                    {data.status === 'awaiting_payment' && transaction?.payment_url && (
                        <a href={transaction.payment_url} className="inline-flex items-center h-11 px-5 rounded-lg bg-primary text-white font-semibold">Continue to Unified Payment</a>
                    )}
                    {data.status === 'awaiting_payment' && transaction?.upload_url && (
                        <Link to={transaction.upload_url} className="inline-flex items-center h-11 px-5 rounded-lg bg-primary text-white font-semibold">Upload payment slip</Link>
                    )}
                    {['failed', 'payment_declined'].includes(data.status) && (
                        <Link to={searchAgainLink(data)} className="inline-flex items-center h-11 px-5 rounded-lg bg-primary text-white font-semibold">Search again</Link>
                    )}
                    {data.test_mode && data.status === 'awaiting_payment' && (
                        <button type="button" onClick={() => runTest('pay')} disabled={testAction !== null} className="inline-flex items-center h-11 px-5 rounded-lg border-2 border-dashed border-current font-semibold cursor-pointer disabled:opacity-60">
                            {testAction === 'pay' ? 'Confirming...' : 'Confirm test payment (sandbox)'}
                        </button>
                    )}
                    {data.test_mode && data.status === 'confirmed' && (
                        <button type="button" onClick={() => runTest('cancel')} disabled={testAction !== null} className="inline-flex items-center h-11 px-5 rounded-lg border-2 border-dashed border-current font-semibold cursor-pointer disabled:opacity-60">
                            {testAction === 'cancel' ? 'Cancelling...' : 'Cancel booking (sandbox)'}
                        </button>
                    )}
                </div>
                {downloadError && <div className="mt-2 text-sm text-red-700">{downloadError}</div>}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <section className="bg-white rounded-xl border border-slate-200/70 p-4 text-sm space-y-3">
                    <h2 className="font-bold text-zinc-900">Your stay</h2>
                    {data.hotel_address && <div className="text-zinc-600">{[data.hotel_address, data.region_name].filter(Boolean).join(', ')}</div>}
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
                        <div><div className="text-xs text-zinc-500">Check-in</div><div className="font-semibold">{dayjs(data.checkin).format('ddd, D MMM YYYY')}</div></div>
                        <div><div className="text-xs text-zinc-500">Check-out</div><div className="font-semibold">{dayjs(data.checkout).format('ddd, D MMM YYYY')}</div></div>
                    </div>
                    <div className="text-zinc-700">{plural(data.nights, 'night')} · {plural(data.guests.length, 'room')} · {plural(totalGuests, 'guest')}</div>
                    <div className="flex items-start gap-2"><MdBed className="shrink-0 mt-0.5" /><span className="font-semibold">{data.room_name}</span></div>
                    {data.meal && <div className="flex items-center gap-2"><MdRestaurant className="shrink-0" />{data.meal}</div>}
                    <div className="flex items-start gap-2">
                        {data.free_cancellation_before ? <MdEventAvailable className="shrink-0 mt-0.5 text-green-700" /> : <MdEventBusy className="shrink-0 mt-0.5" />}
                        <span>{data.free_cancellation_before ? `Free cancellation until ${formatDeadline(data.free_cancellation_before)}` : 'Non-refundable'}</span>
                    </div>
                </section>

                <section className="bg-white rounded-xl border border-slate-200/70 p-4 text-sm space-y-3">
                    <h2 className="font-bold text-zinc-900">Guests</h2>
                    {data.rooms.map((room, index) => (
                        <div key={index}>
                            <div className="text-xs text-zinc-500">Room {index + 1}</div>
                            <div>{room.guests.map((guest) => `${guest.first_name} ${guest.last_name}${guest.is_child ? ` (child, ${guest.age})` : ''}`).join(', ')}</div>
                        </div>
                    ))}
                    <div className="border-t border-slate-200 pt-3 space-y-1">
                        <h2 className="font-bold text-zinc-900">Payment</h2>
                        {data.discount > 0 && <div className="flex justify-between text-green-700"><span>Voucher {data.voucher_code}</span><span>- {formatMoney(data.discount, data.currency)}</span></div>}
                        <div className="flex justify-between font-semibold"><span>Total paid online</span><span className="tabular-nums">{formatMoney(data.amount, data.currency)}</span></div>
                        {transaction && <div className="text-xs text-zinc-500">{transaction.payment_type === 'UNIFIED_PAYMENT_TRANSFER' ? 'Unified Payment checkout' : 'Bank transfer'} · {transaction.payment_status}</div>}
                        {hotelTaxes.length > 0 && (
                            <div className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                                <div className="font-semibold">Payable at the hotel</div>
                                {hotelTaxes.map((tax, index) => <div key={index}>{tax.name.replace(/_/g, ' ')}: {formatMoney(tax.amount, tax.currency)}</div>)}
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </div>
    )
}

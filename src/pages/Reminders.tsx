import { useMemo, useState } from 'react'
import { CircleAlert, Mail, MessageSquare } from 'lucide-react'
import type { NotificationKind } from '@/types'
import { formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { findPatient, patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { Button, Empty, PageTitle, Segmented, Toggle } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'

const KIND: Record<NotificationKind, string> = {
  'Booking Confirmation': 'Booking confirmed', 'Reminder - 24h': 'Day-before reminder', 'Reminder - 2h': 'Two-hour reminder', 'Follow-up Due': 'Time for a follow-up', Cancellation: 'Cancelled', 'Queue Called': 'Doctor is ready', Reschedule: 'New time',
}

export default function Reminders() {
  const { state, updateSettings, retryNotification, runReminderScan } = useClinic()
  const toast = useToast()
  const s = state.reminderSettings
  const [show, setShow] = useState<'all' | 'SMS' | 'Email' | 'Failed'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [limit, setLimit] = useState(25)
  const list = useMemo(() => state.notifications.filter((n) => show === 'all' || (show === 'Failed' ? n.status === 'Failed' : n.channel === show)).sort((a, b) => (b.sentAt ?? b.scheduledFor).localeCompare(a.sentAt ?? a.scheduledFor)), [state.notifications, show])
  const open = list.find((n) => n.id === openId) ?? list[0]
  const failed = state.notifications.filter((n) => n.status === 'Failed').length
  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-6 lg:px-6">
      <PageTitle title="Reminders" note="Texts and emails go out on their own. In this demo they are simulated, so nobody is contacted.">
        <Button onClick={() => { const r = runReminderScan({ silent: true }); toast.push({ title: r.sent ? `${r.sent} ${r.sent === 1 ? 'message' : 'messages'} sent` : 'Everything due has already gone out' }) }}>Send what is due now</Button>
      </PageTitle>
      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)_340px]">
        <section aria-label="What to send" className="card self-start p-5">
          <Toggle label="Send messages" checked={s.enabled} onChange={(enabled) => updateSettings({ enabled })} />
          <div className={cn('mt-2 border-t border-line pt-2', !s.enabled && 'opacity-60')}>
            <Toggle label="When a visit is booked" checked={s.confirmOnBooking} onChange={(v) => updateSettings({ confirmOnBooking: v })} />
            <Toggle label="The day before" checked={s.remind24h} onChange={(v) => updateSettings({ remind24h: v })} />
            <Toggle label="Two hours before" checked={s.remind2h} onChange={(v) => updateSettings({ remind2h: v })} />
            <Toggle label="When a follow-up is due" checked={s.followUpReminders} onChange={(v) => updateSettings({ followUpReminders: v })} />
          </div>
          <div className="mt-2 border-t border-line pt-2">
            <Toggle label="By text" checked={s.smsEnabled} onChange={(v) => updateSettings({ smsEnabled: v })} />
            <Toggle label="By email" checked={s.emailEnabled} onChange={(v) => updateSettings({ emailEnabled: v })} />
          </div>
        </section>
        <section aria-label="Messages" className="min-w-0">
          <Segmented label="Show" className="mb-3" value={show} onChange={(v) => { setShow(v); setOpenId(null) }} options={[{ value: 'all', label: 'All' }, { value: 'SMS', label: 'Texts' }, { value: 'Email', label: 'Emails' }, { value: 'Failed', label: failed ? `Not delivered (${failed})` : 'Not delivered' }]} />
          <div className="card overflow-hidden">
            {list.length === 0 ? <Empty title={show === 'Failed' ? 'Everything was delivered' : 'No messages yet'}>Book or move an appointment and the message shows up here.</Empty> : (
              <ul className="divide-y divide-line">
                {list.slice(0, limit).map((n) => (
                  <li key={n.id} className={cn('flex items-center', open?.id === n.id && 'bg-brand-soft')}>
                    <button type="button" aria-pressed={open?.id === n.id} onClick={() => setOpenId(n.id)} className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left">
                      {n.channel === 'SMS' ? <MessageSquare className="h-5 w-5 shrink-0 text-muted" aria-label="Text" /> : <Mail className="h-5 w-5 shrink-0 text-muted" aria-label="Email" />}
                      <span className="min-w-0 flex-1"><span className="block truncate font-bold leading-tight">{patientName(findPatient(state, n.patientId))}</span><span className="block text-sm text-muted">{KIND[n.kind]}, {formatDateTime(n.sentAt ?? n.scheduledFor)}</span>{n.status === 'Failed' && <span className="flex items-center gap-1 text-sm font-semibold text-alert"><CircleAlert className="h-4 w-4 shrink-0" aria-hidden />{n.failureReason}</span>}</span>
                      {n.status === 'Queued' && <span className="text-sm font-semibold text-warm">Sending</span>}
                    </button>
                    {n.status === 'Failed' && <Button className="mr-3" onClick={() => { retryNotification(n.id); window.setTimeout(() => runReminderScan({ silent: true }), 600); toast.push({ title: 'Trying again', description: 'It will fail again if the patient still has no address or number.' }) }}>Try again</Button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {list.length > limit && <div className="mt-3 text-center"><Button onClick={() => setLimit((l) => l + 25)}>Show older messages</Button></div>}
        </section>
        {open && (
          <aside aria-label="Message preview" className="card self-start p-5 lg:col-start-2 xl:sticky xl:top-4 xl:col-start-3">
            <p className="text-sm text-muted">{open.channel === 'SMS' ? 'Text' : 'Email'} to {open.to || 'nobody yet'}</p>
            {open.channel === 'Email' && <p className="mt-1 font-bold">{open.subject}</p>}
            <p className={cn('mt-3 whitespace-pre-line', open.channel === 'SMS' && 'rounded-2xl rounded-bl-md bg-paper p-4')}>{open.body}</p>
          </aside>
        )}
      </div>
    </div>
  )
}

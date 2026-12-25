import { useState } from 'react'
import { Download, Printer } from 'lucide-react'
import type { Prescription } from '@/types'
import { ageFromDob, formatDateLong } from '@/lib/dates'
import { downloadPrescriptionPdf, openPrescriptionPdf } from '@/lib/prescriptionPdf'
import { findClinic, findDoctor, findPatient, patientName } from '@/store/selectors'
import { useClinic } from '@/store/ClinicProvider'
import { Button, Modal } from '@/components/ui'
import { useToast } from '@/components/ui/ToastProvider'

export function RxDialog({ prescription, onClose, onRenew }: { prescription: Prescription; onClose: () => void; onRenew?: () => void }) {
  const { state } = useClinic()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const patient = findPatient(state, prescription.patientId)
  const doctor = findDoctor(state, prescription.doctorId)
  const clinic = findClinic(state, prescription.clinicId)
  if (!patient || !doctor || !clinic) return null
  const input = { prescription, patient, doctor, clinic }
  const run = async (job: (i: typeof input) => Promise<void>, done?: string) => {
    setBusy(true)
    try {
      await job(input)
      if (done) toast.push({ title: done })
    } catch {
      toast.push({ title: 'The PDF could not be made', description: 'Please try again.', variant: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      wide
      title={`Prescription ${prescription.rxNumber}`}
      onClose={onClose}
      footer={
        <>
          {onRenew && <Button className="mr-auto" onClick={onRenew}>Renew</Button>}
          <Button disabled={busy} onClick={() => run(openPrescriptionPdf)}><Printer className="h-4 w-4" aria-hidden /> Print</Button>
          <Button kind="primary" disabled={busy} onClick={() => run(downloadPrescriptionPdf, 'PDF downloaded')}><Download className="h-4 w-4" aria-hidden /> Download PDF</Button>
        </>
      }
    >
      <article className="rounded-2xl border border-line p-5 sm:p-7">
        <header className="flex flex-wrap justify-between gap-3 border-b-2 border-brand pb-4">
          <div>
            <p className="text-lg font-extrabold">{doctor.name}</p>
            <p className="text-sm text-muted">{doctor.qualifications}<br />Licence number {doctor.registrationNo}</p>
          </div>
          <p className="text-sm text-muted sm:text-right">ClinicCare {clinic.name}<br />{clinic.address}<br />{clinic.phone}</p>
        </header>
        <p className="mt-4">
          <strong>{patientName(patient)}</strong>, {ageFromDob(patient.dob)} years old<br />
          <span className="text-muted">{formatDateLong(prescription.date)}. {prescription.diagnosis}</span>
        </p>
        <p className="mt-3 font-serif text-3xl italic text-brand" aria-hidden>Rx</p>
        <ol className="mt-1 space-y-3">
          {prescription.items.map((item, i) => (
            <li key={item.id} className="flex gap-3">
              <span className="font-bold">{i + 1}.</span>
              <span>
                <strong>{item.genericName} {item.strength}</strong><br />
                {item.dosage}, {item.frequency.toLowerCase()} for {item.durationDays} days. {item.instructions}
              </span>
            </li>
          ))}
        </ol>
        {prescription.generalAdvice && <p className="mt-5 border-t border-line pt-3">{prescription.generalAdvice}</p>}
        {prescription.followUpDate && <p className="mt-2 font-semibold">Come back on {formatDateLong(prescription.followUpDate)}</p>}
      </article>
    </Modal>
  )
}

import type { jsPDF } from 'jspdf'
import type { Clinic, Doctor, Patient, Prescription } from '@/types'
import { ageFromDob, formatDateLong } from './dates'

const MARGIN = 14
const PAGE_WIDTH = 210
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2

interface RenderInput {
  prescription: Prescription
  patient: Patient
  doctor: Doctor
  clinic: Clinic
}

/**
 * Builds an A4 prescription document. jsPDF weighs ~500 kB, so it is pulled in
 * on demand the first time a prescription is printed rather than at page load.
 */
export async function buildPrescriptionPdf({
  prescription,
  patient,
  doctor,
  clinic,
}: RenderInput): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  let y = MARGIN

  /* ---- Letterhead ---- */
  doc.setFillColor(20, 90, 95)
  doc.rect(0, 0, PAGE_WIDTH, 30, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  const heading = `ClinicCare ${clinic.name}`
  let size = 16
  doc.setFontSize(size)
  while (size > 9 && doc.getTextWidth(heading) > 128) doc.setFontSize((size -= 1))
  doc.text(heading, MARGIN, 11)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  const address: string[] = doc.splitTextToSize(clinic.address, 125)
  doc.text(address, MARGIN, 17)
  doc.text(`Tel: ${clinic.phone}`, MARGIN, 18 + address.length * 3.6)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('Prescription', PAGE_WIDTH - MARGIN, 13, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(prescription.rxNumber, PAGE_WIDTH - MARGIN, 19, { align: 'right' })
  doc.text(formatDateLong(prescription.date), PAGE_WIDTH - MARGIN, 24, { align: 'right' })

  y = 38
  doc.setTextColor(30, 41, 59)

  /* ---- Prescriber ---- */
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(doctor.name, MARGIN, y)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(100, 116, 139)
  doc.text(`${doctor.qualifications}`, MARGIN, y + 4.5)
  doc.text(`Licence number ${doctor.registrationNo}`, MARGIN, y + 9)

  y += 15
  doc.setDrawColor(226, 232, 240)
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y)
  y += 7

  /* ---- Patient block ---- */
  doc.setTextColor(30, 41, 59)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text('Patient', MARGIN, y)
  y += 5

  const patientRows: [string, string][] = [
    ['Name', `${patient.firstName} ${patient.lastName}`],
    ['Number', patient.mrn],
    ['Age and sex', `${ageFromDob(patient.dob)}, ${patient.gender.toLowerCase()}`],
    ['Blood type', patient.bloodGroup || 'Not known'],
    ['Phone', patient.phone],
    ['Allergies', patient.allergies.length ? patient.allergies.join(', ') : 'None recorded'],
  ]

  doc.setFontSize(9)
  for (let i = 0; i < patientRows.length; i += 2) {
    let lines = 1
    patientRows.slice(i, i + 2).forEach(([label, value], column) => {
      const x = MARGIN + column * (CONTENT_WIDTH / 2)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(100, 116, 139)
      doc.text(`${label}:`, x, y)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(30, 41, 59)
      const wrapped: string[] = doc.splitTextToSize(value, CONTENT_WIDTH / 2 - 27)
      doc.text(wrapped, x + 24, y)
      lines = Math.max(lines, wrapped.length)
    })
    y += 5.5 + (lines - 1) * 4
  }
  y += 3

  /* ---- Diagnosis ---- */
  if (prescription.diagnosis) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(30, 41, 59)
    doc.text('Diagnosis', MARGIN, y)
    y += 5
    doc.setFont('helvetica', 'normal')
    const diagnosisLines = doc.splitTextToSize(prescription.diagnosis, CONTENT_WIDTH)
    doc.text(diagnosisLines, MARGIN, y)
    y += diagnosisLines.length * 4.5 + 3
  }

  /* ---- Rx symbol + medicine table ---- */
  doc.setFont('times', 'bolditalic')
  doc.setFontSize(20)
  doc.setTextColor(20, 90, 95)
  doc.text('Rx', MARGIN, y + 4)
  y += 12

  const columns = [
    { title: '#', width: 8 },
    { title: 'Medicine', width: 58 },
    { title: 'Dose', width: 28 },
    { title: 'How often', width: 34 },
    { title: 'For', width: 24 },
    { title: 'Form', width: 30 },
  ]

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249)
    doc.rect(MARGIN, y - 4.5, CONTENT_WIDTH, 7, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(71, 85, 105)
    let x = MARGIN + 2
    for (const column of columns) {
      doc.text(column.title, x, y)
      x += column.width
    }
    y += 6
  }

  drawTableHeader()

  doc.setFont('helvetica', 'normal')
  doc.setTextColor(30, 41, 59)

  prescription.items.forEach((item, index) => {
    if (y > 250) {
      doc.addPage()
      y = MARGIN + 6
      drawTableHeader()
    }

    const nameLines: string[] = doc.splitTextToSize(
      `${item.name} ${item.strength}`.trim(),
      columns[1].width - 3,
    )
    const genericLine = item.genericName && item.genericName !== item.name ? `(${item.genericName})` : ''

    let x = MARGIN + 2
    doc.setFontSize(8.5)
    doc.setFont('helvetica', 'normal')
    doc.text(String(index + 1), x, y)
    x += columns[0].width

    doc.setFont('helvetica', 'bold')
    doc.text(nameLines, x, y)

    // Track the lowest baseline used by this row so nothing overlaps.
    let bottom = y + (nameLines.length - 1) * 4

    if (genericLine) {
      bottom += 3.8
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(7.5)
      doc.setTextColor(100, 116, 139)
      doc.text(genericLine, x, bottom)
      doc.setTextColor(30, 41, 59)
      doc.setFontSize(8.5)
    }
    x += columns[1].width

    doc.setFont('helvetica', 'normal')
    doc.text(item.dosage || '', x, y)
    x += columns[2].width
    doc.text(item.frequency || '', x, y)
    x += columns[3].width
    doc.text(item.durationDays ? `${item.durationDays} days` : '', x, y)
    x += columns[4].width
    doc.text(item.form, x, y)

    if (item.instructions) {
      const instructionLines: string[] = doc.splitTextToSize(
        item.instructions,
        CONTENT_WIDTH - columns[0].width - 4,
      )
      doc.setFontSize(7.5)
      doc.setTextColor(100, 116, 139)
      bottom += 3.8
      doc.text(instructionLines, MARGIN + columns[0].width + 2, bottom)
      bottom += (instructionLines.length - 1) * 3.4
      doc.setTextColor(30, 41, 59)
      doc.setFontSize(8.5)
    }

    y = bottom + 5.5
    doc.setDrawColor(241, 245, 249)
    doc.line(MARGIN, y - 4, PAGE_WIDTH - MARGIN, y - 4)
  })

  y += 4

  /* ---- Advice & follow-up ---- */
  if (prescription.generalAdvice) {
    if (y > 245) {
      doc.addPage()
      y = MARGIN + 6
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('Advice', MARGIN, y)
    y += 5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    const adviceLines = doc.splitTextToSize(prescription.generalAdvice, CONTENT_WIDTH)
    doc.text(adviceLines, MARGIN, y)
    y += adviceLines.length * 4.2 + 4
  }

  if (prescription.followUpDate) {
    doc.setFillColor(224, 238, 237)
    doc.setDrawColor(224, 238, 237)
    doc.roundedRect(MARGIN, y - 4, CONTENT_WIDTH, 9, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(20, 90, 95)
    doc.text(`Come back on ${formatDateLong(prescription.followUpDate)}`, MARGIN + 3, y + 1.5)
    doc.setTextColor(30, 41, 59)
    y += 12
  }

  /* ---- Signature & footer ---- */
  const signatureY = Math.max(y + 16, 250)
  doc.setDrawColor(148, 163, 184)
  doc.line(PAGE_WIDTH - MARGIN - 55, signatureY, PAGE_WIDTH - MARGIN, signatureY)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text(doctor.name, PAGE_WIDTH - MARGIN, signatureY + 5, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(100, 116, 139)
  doc.text(`Licence number ${doctor.registrationNo}`, PAGE_WIDTH - MARGIN, signatureY + 9.5, {
    align: 'right',
  })

  doc.setFontSize(7)
  doc.text(
    'Sample from a software demo. The patient, doctor and clinic are fictional. Not a valid prescription.',
    MARGIN,
    285,
    { maxWidth: CONTENT_WIDTH },
  )

  return doc
}

export async function downloadPrescriptionPdf(input: RenderInput) {
  const doc = await buildPrescriptionPdf(input)
  const name = `${input.prescription.rxNumber}_${input.patient.lastName}_${input.prescription.date}.pdf`
  doc.save(name.replace(/[^\p{L}\p{N}._-]+/gu, '-'))
}

export async function openPrescriptionPdf(input: RenderInput) {
  const doc = await buildPrescriptionPdf(input)
  doc.autoPrint()
  window.open(doc.output('bloburl'), '_blank')
}

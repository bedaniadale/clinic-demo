import type {
  Appointment,
  AppointmentStatus,
  Clinic,
  ClinicState,
  Doctor,
  Invoice,
  Patient,
  Prescription,
  PrescriptionItem,
  SoapNote,
  Vitals,
  VisitType,
  VisitTypeSetting,
  WeeklySchedule,
} from '@/types'
import { MEDICINES } from './medicines'
import { TEMPLATES, templateById, type VisitTemplate } from './templates'
import { startClinicDay } from '@/lib/clock'
import { addDays, combine, fromISODate, minutesToTime, now, timeToMinutes, toISODate, todayISO } from '@/lib/dates'
import { VISIT_TYPE_LABEL } from '@/lib/labels'
import { linesFor } from '@/lib/plan'
import { dispatchDueMessages, scanForDueReminders } from '@/lib/notifications'

export const STATE_VERSION = 11

/**
 * Every number in the demo is 0900 000 plus four digits, a form that reads as a
 * sample. Each person gets their own: clinics from 0001, doctors from 0011,
 * patients from 0101 and emergency contacts from 5001.
 */
const sampleNumber = (n: number) => `0900 000 ${String(n).padStart(4, '0')}`

export const CLINICS: Clinic[] = [
  {
    id: 'cl_angeles',
    code: 'A',
    name: 'Angeles clinic',
    address: '2F Sampaguita Building, Sto. Rosario Street, Angeles City',
    phone: sampleNumber(1),
  },
  {
    id: 'cl_mabalacat',
    code: 'M',
    name: 'Mabalacat clinic',
    address: 'G/F Camia Plaza, MacArthur Highway, Mabalacat City',
    phone: sampleNumber(2),
  },
]

export const VISIT_TYPES: Record<VisitType, VisitTypeSetting> = {
  'New Consultation': { minutes: 30, feeDelta: 200 },
  'Follow-up': { minutes: 15, feeDelta: 0 },
  Procedure: { minutes: 45, feeDelta: 1200 },
  Teleconsult: { minutes: 15, feeDelta: -100 },
}

/**
 * Doctors' days off are placed relative to today, so every doctor is in on the
 * day the demo is opened and the calendar is never half empty.
 */
function week(
  offIn: number,
  windows: [string, string][],
  clinicId: string,
  other?: { inDays: number; clinicId: string },
): WeeklySchedule {
  const today = now().getDay()
  const schedule: WeeklySchedule = {}
  for (let day = 0; day < 7; day += 1) {
    if (day === (today + offIn) % 7) continue
    const at = other && day === (today + other.inDays) % 7 ? other.clinicId : clinicId
    schedule[day] = windows.map(([start, end]) => ({ start, end, clinicId: at }))
  }
  return schedule
}

function buildDoctors(): Doctor[] {
  const base = { slotMinutes: 15, timeOff: [] as string[], active: true }
  return [
    {
      ...base,
      id: 'doc_reyes',
      name: 'Dr. Angela Reyes',
      specialty: 'Family care',
      qualifications: 'MD, Diplomate in Family Medicine',
      registrationNo: '0112408',
      email: 'a.reyes@example.com',
      phone: sampleNumber(11),
      consultationFee: 600,
      color: '#1d8a85',
      photo: 'people/reyes.webp',
      room: 'Room 1',
      schedule: week(3, [['08:00', '12:00'], ['13:00', '16:30']], 'cl_angeles'),
    },
    {
      ...base,
      id: 'doc_santos',
      name: 'Dr. Miguel Santos',
      specialty: 'Cardiology',
      qualifications: 'MD, Fellow in Cardiology',
      registrationNo: '0098315',
      email: 'm.santos@example.com',
      phone: sampleNumber(12),
      consultationFee: 1000,
      color: '#d4574e',
      photo: 'people/santos.webp',
      room: 'Room 2',
      schedule: week(1, [['09:00', '12:30'], ['13:30', '17:00']], 'cl_angeles', { inDays: 4, clinicId: 'cl_mabalacat' }),
    },
    {
      ...base,
      id: 'doc_lim',
      name: 'Dr. Teresa Lim',
      specialty: 'Pediatrics',
      qualifications: 'MD, Diplomate in Pediatrics',
      registrationNo: '0104772',
      email: 't.lim@example.com',
      phone: sampleNumber(13),
      consultationFee: 700,
      color: '#c98a12',
      photo: 'people/lim.webp',
      room: 'Room 3',
      schedule: week(5, [['08:30', '12:00'], ['13:00', '16:00']], 'cl_angeles'),
    },
    {
      ...base,
      id: 'doc_mehta',
      name: 'Dr. Arjun Mehta',
      specialty: 'Orthopedics',
      qualifications: 'MD, Fellow in Orthopedic Surgery',
      registrationNo: '0121096',
      email: 'a.mehta@example.com',
      phone: sampleNumber(14),
      consultationFee: 900,
      color: '#3f74d1',
      photo: 'people/mehta.webp',
      room: 'Room 4',
      schedule: week(2, [['10:00', '13:00'], ['14:00', '17:00']], 'cl_angeles', { inDays: 5, clinicId: 'cl_mabalacat' }),
    },
    {
      ...base,
      id: 'doc_navarro',
      name: 'Dr. Isabel Navarro',
      specialty: 'Dermatology',
      qualifications: 'MD, Diplomate in Dermatology',
      registrationNo: '0133581',
      email: 'i.navarro@example.com',
      phone: sampleNumber(15),
      consultationFee: 800,
      color: '#8257c9',
      photo: 'people/navarro.webp',
      room: 'Room 5',
      schedule: week(6, [['09:00', '12:00'], ['13:00', '17:00']], 'cl_angeles'),
    },
    {
      ...base,
      id: 'doc_delacruz',
      name: 'Dr. Marco Dela Cruz',
      specialty: 'Endocrinology',
      qualifications: 'MD, Fellow in Endocrinology',
      registrationNo: '0109954',
      email: 'm.delacruz@example.com',
      phone: sampleNumber(16),
      consultationFee: 950,
      color: '#5a9a36',
      photo: 'people/delacruz.webp',
      room: 'Room 1',
      schedule: week(4, [['08:00', '12:00'], ['13:00', '15:30']], 'cl_mabalacat', { inDays: 2, clinicId: 'cl_angeles' }),
    },
  ]
}

/* first, last, age, gender, blood, allergies, conditions, town */
type Row = [string, string, number, 'F' | 'M', string, string[], string[], string]
const ADULTS: Row[] = [
  ['Marisol', 'Aquino', 29, 'F', 'O+', ['Penicillin'], [], 'Balibago, Angeles City'],
  ['Roberto', 'Mendoza', 58, 'M', 'B+', [], ['Hypertension'], 'Dau, Mabalacat City'],
  ['Corazon', 'Villanueva', 67, 'F', 'AB+', ['Sulfa drugs'], ['Type 2 diabetes', 'Knee osteoarthritis'], 'Sto. Domingo, Angeles City'],
  ['Eduardo', 'Pangilinan', 63, 'M', 'A+', ['Ibuprofen'], ['Coronary artery disease'], 'Mabiga, Mabalacat City'],
  ['Katrina', 'Salonga', 24, 'F', 'O+', [], ['Acne'], 'Malabanias, Angeles City'],
  ['Jerome', 'Tolentino', 34, 'M', 'O-', [], [], 'Pampang, Angeles City'],
  ['Aileen', 'Bautista', 41, 'F', 'A+', [], ['Hypothyroidism'], 'San Fernando'],
  ['Noel', 'Castillo', 52, 'M', 'B+', [], ['Hypertension'], 'Magalang'],
  ['Grace', 'Manalo', 37, 'F', 'O+', ['Latex'], ['Migraine'], 'Cutcut, Angeles City'],
  ['Ramon', 'Sison', 71, 'M', 'A-', ['Aspirin'], ['Hypertension', 'High cholesterol'], 'Porac'],
  ['Bea', 'Ocampo', 26, 'F', 'B+', [], ['Eczema'], 'Pulung Maragul, Angeles City'],
  ['Dennis', 'Lacson', 45, 'M', 'O+', [], [], 'Dau, Mabalacat City'],
  ['Lourdes', 'David', 60, 'F', 'AB-', [], ['Type 2 diabetes'], 'Sapang Bato, Angeles City'],
  ['Paolo', 'Guevarra', 31, 'M', 'O+', [], [], 'Balibago, Angeles City'],
  ['Cecilia', 'Roxas', 49, 'F', 'A+', [], ['High cholesterol'], 'Camachiles, Mabalacat City'],
  ['Victor', 'Yap', 55, 'M', 'B-', [], ['Low back pain'], 'Anunas, Angeles City'],
  ['Hannah', 'Lopez', 33, 'F', 'O+', ['Shellfish'], [], 'Telabastagan'],
  ['Rico', 'Fernando', 39, 'M', 'A+', [], ['Acid reflux'], 'Mexico, Pampanga'],
  ['Imelda', 'Cortez', 64, 'F', 'O+', [], ['Knee osteoarthritis'], 'Dolores, Mabalacat City'],
  ['Anton', 'Garcia', 28, 'M', 'B+', [], [], 'Clark'],
  ['Sheila', 'Pineda', 46, 'F', 'O+', [], ['Hypothyroidism'], 'Bacolor'],
  ['Gilbert', 'Tan', 57, 'M', 'AB+', [], ['Type 2 diabetes', 'Hypertension'], 'Nepo, Angeles City'],
  ['Joanna', 'Rivera', 22, 'F', 'A+', [], ['Acne'], 'Sto. Rosario, Angeles City'],
  ['Manuel', 'Dizon', 69, 'M', 'O+', [], ['Coronary artery disease'], 'Magalang'],
  ['Carla', 'Soriano', 35, 'F', 'B+', [], [], 'Cuayan, Angeles City'],
  ['Francis', 'Lagman', 43, 'M', 'O+', [], [], 'Mabiga, Mabalacat City'],
  ['Olive', 'Santiago', 38, 'F', 'O+', [], [], 'Balibago, Angeles City'],
  ['Lito', 'Baluyut', 47, 'M', 'A+', [], [], 'Magalang'],
  ['Trina', 'Espino', 27, 'F', 'B+', [], [], 'Clark'],
  ['Arturo', 'Lumanlan', 61, 'M', 'O+', [], [], 'Porac'],
  ['Wilma', 'Tiglao', 53, 'F', 'AB+', [], [], 'San Fernando'],
  ['Jun', 'Sarmiento', 36, 'M', 'O+', [], [], 'Dau, Mabalacat City'],
  ['Rhea', 'Buan', 30, 'F', 'A+', ['Dust mites'], [], 'Pampang, Angeles City'],
  ['Conrado', 'Pabalan', 66, 'M', 'B+', [], [], 'Bacolor'],
]
const CHILDREN: Row[] = [
  ['Enzo', 'Navidad', 7, 'M', 'O+', [], ['Asthma'], 'Balibago, Angeles City'],
  ['Mia', 'Torres', 5, 'F', 'A+', [], [], 'Pandan, Angeles City'],
  ['Lucas', 'Aguilar', 9, 'M', 'B+', ['Peanuts'], [], 'Dau, Mabalacat City'],
  ['Sofia', 'Ramirez', 3, 'F', 'O+', [], [], 'San Fernando'],
  ['Gabriel', 'Cruz', 11, 'M', 'O+', [], ['Asthma'], 'Malabanias, Angeles City'],
  ['Ella', 'Magno', 6, 'F', 'AB+', [], [], 'Magalang'],
  ['Nathan', 'Policarpio', 4, 'M', 'A+', [], [], 'Camachiles, Mabalacat City'],
  ['Chloe', 'Vergara', 8, 'F', 'B+', ['Amoxicillin'], [], 'Cutcut, Angeles City'],
  ['Andrei', 'Sumulong', 2, 'M', 'O-', [], [], 'Pampang, Angeles City'],
  ['Isla', 'Marquez', 10, 'F', 'O+', [], [], 'Porac'],
]

const WOMEN = ['Abigail', 'Ana', 'Angelica', 'Bianca', 'Carmela', 'Celeste', 'Diana', 'Divina', 'Elena', 'Fatima', 'Gemma', 'Ines', 'Jasmine', 'Joy', 'Karen', 'Leah', 'Liza', 'Maricel', 'Melissa', 'Nina', 'Patricia', 'Rosario', 'Teresita', 'Vilma']
const MEN = ['Alfredo', 'Allan', 'Arnel', 'Benjie', 'Carlo', 'Cesar', 'Danilo', 'Edwin', 'Ernesto', 'Felix', 'Gerald', 'Henry', 'Ian', 'Jaime', 'Joel', 'Kevin', 'Leo', 'Marvin', 'Nestor', 'Oscar', 'Raul', 'Rommel', 'Sergio', 'Winston']
const GIRLS = ['Althea', 'Amara', 'Bella', 'Clara', 'Daniela', 'Faith', 'Gia', 'Hazel', 'Julia', 'Luna', 'Nicole', 'Samantha', 'Yuna', 'Zoe']
const BOYS = ['Aiden', 'Caleb', 'Dominic', 'Elijah', 'Ethan', 'Isaac', 'Jacob', 'Joaquin', 'Liam', 'Mateo', 'Noah', 'Rafael', 'Santino', 'Theo']
const SURNAMES = ['Abad', 'Alonzo', 'Bernardo', 'Bondoc', 'Cabrera', 'Calma', 'Canlas', 'Carreon', 'Cunanan', 'Dayrit', 'Domingo', 'Escoto', 'Feliciano', 'Galang', 'Guinto', 'Henson', 'Hipolito', 'Ignacio', 'Jimenez', 'Lazatin', 'Liwanag', 'Macapagal', 'Mallari', 'Manalang', 'Mercado', 'Miranda', 'Nepomuceno', 'Nicdao', 'Ocampo', 'Panlilio', 'Paras', 'Quiambao', 'Razon', 'Salas', 'Samson', 'Sicat', 'Tayag', 'Timbol', 'Valencia', 'Zapata']
const TOWNS = ['Balibago, Angeles City', 'Dau, Mabalacat City', 'Pandan, Angeles City', 'Mabiga, Mabalacat City', 'Magalang', 'Porac', 'San Fernando', 'Cutcut, Angeles City', 'Bacolor']

/** What each kind of visit says about the patient. */
const CONDITION: Record<string, string> = {
  bp: 'Hypertension',
  postpci: 'Coronary artery disease',
  asthma: 'Asthma',
  knee: 'Knee osteoarthritis',
  eczema: 'Eczema',
  acne: 'Acne',
  diabetes: 'Type 2 diabetes',
  thyroid: 'Hypothyroidism',
}
const AGES: Record<string, [number, number]> = {
  bp: [42, 72],
  postpci: [54, 74],
  knee: [52, 76],
  diabetes: [40, 70],
  acne: [16, 29],
  sprain: [18, 38],
}

/** Small seeded generator so every fresh demo looks the same. */
function prng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildPatients(rand: () => number): Patient[] {
  return [...ADULTS, ...CHILDREN].map(([first, last, age, gender, blood, allergies, conditions, town], i) => {
    const born = addDays(now(), -Math.round(age * 365.25 + 40 + rand() * 280))
    const phone = sampleNumber(101 + i)
    const child = age < 18
    return {
      id: `pat_${i + 1}`,
      mrn: `P-${20410 + i * 13}`,
      firstName: first,
      lastName: last,
      dob: toISODate(born),
      gender: gender === 'F' ? 'Female' : 'Male',
      phone,
      email: i === 11 ? '' : `${first}.${last}`.toLowerCase().replace(/\s/g, '') + '@example.com',
      address: town,
      bloodGroup: blood,
      allergies,
      chronicConditions: conditions,
      emergencyContact: `${child ? 'Parent' : 'Family'}, ${sampleNumber(5001 + i)}`,
      registeredAt: addDays(now(), -Math.round(120 + rand() * 1200)).toISOString(),
    }
  })
}

const EMPTY_VITALS: Vitals = {
  bpSystolic: '',
  bpDiastolic: '',
  pulse: '',
  temperature: '',
  spo2: '',
  respiratoryRate: '',
  weightKg: '',
  heightCm: '',
}

const age = (patient: Patient) => (now().getTime() - fromISODate(patient.dob).getTime()) / 31557600000

function vitalsFor(patient: Patient, rand: () => number, extra: Partial<Vitals> = {}): Vitals {
  const years = age(patient)
  const child = years < 13
  const high = patient.chronicConditions.includes('Hypertension')
  const seed = Number(patient.id.slice(4))
  const pick = (from: number, to: number) => String(Math.round(from + rand() * (to - from)))
  return {
    ...EMPTY_VITALS,
    bpSystolic: child ? pick(92, 104) : high ? pick(130, 142) : pick(110, 124),
    bpDiastolic: child ? pick(56, 66) : high ? pick(82, 90) : pick(70, 80),
    pulse: child ? pick(84, 100) : pick(66, 82),
    temperature: (36.4 + rand() * 0.5).toFixed(1),
    spo2: pick(97, 99),
    respiratoryRate: child ? pick(20, 24) : pick(14, 18),
    weightKg: child ? String(Math.round(9 + years * 2.6)) : String(patient.gender === 'Male' ? 66 + (seed % 5) * 4 : 52 + (seed % 6) * 3),
    heightCm: child ? String(Math.round(78 + years * 6.2)) : String(patient.gender === 'Male' ? 164 + (seed % 4) * 4 : 152 + (seed % 5) * 3),
    ...extra,
  }
}

export function itemsFromTemplate(template: VisitTemplate, prefix: string): PrescriptionItem[] {
  return template.rx.map((line, i) => {
    const medicine = MEDICINES.find((m) => m.id === line.medicineId)!
    return {
      id: `${prefix}_${i}`,
      medicineId: medicine.id,
      name: medicine.genericName,
      genericName: medicine.genericName,
      form: medicine.form,
      strength: line.strength,
      dosage: line.dosage,
      frequency: line.frequency,
      durationDays: line.days,
      route: '',
      instructions: line.instructions,
    }
  })
}

export function buildSeedState(): ClinicState {
  startClinicDay()
  const rand = prng(20417)
  const today = todayISO()
  const doctors = buildDoctors()
  const patients = buildPatients(rand)
  const P = (last: string) => patients.find((p) => p.lastName === last)!
  const doc = (id: string) => doctors.find((d) => d.id === id)!
  const day = (n: number) => toISODate(addDays(now(), n))
  const at = (date: string, time: string, plus = 0) =>
    new Date(combine(date, time).getTime() + plus * 60000).toISOString()

  const appointments: Appointment[] = []
  const soapNotes: SoapNote[] = []
  const prescriptions: Prescription[] = []
  const invoices: Invoice[] = []
  const tokens = new Map<string, number>()
  let serial = 0

  const token = (clinicId: string, date: string) => {
    const key = clinicId + date
    const next = (tokens.get(key) ?? 0) + 1
    tokens.set(key, next)
    return `${CLINICS.find((c) => c.id === clinicId)!.code}-${String(next).padStart(3, '0')}`
  }

  const writeNote = (a: { id?: string; patientId: string; doctorId: string; date: string; start: string; clinicId: string }, template: VisitTemplate, vitals: Vitals) => {
    serial += 1
    const doctor = doc(a.doctorId)
    const patient = patients.find((p) => p.id === a.patientId)!
    const stamp = at(a.date, a.start, 12)
    const followUpDate = template.followUpDays
      ? toISODate(addDays(fromISODate(a.date), template.followUpDays))
      : undefined
    const noteId = `note_${serial}`
    const allergic = patient.allergies.join(' ').toLowerCase()
    const items = itemsFromTemplate(template, `rxi_${serial}`).filter(
      (item) => !(/penicillin|amoxicillin/.test(allergic) && /amoxicillin/i.test(item.name)) && !(/ibuprofen|aspirin/.test(allergic) && /ibuprofen|aspirin|diclofenac/i.test(item.name)),
    )
    const advice = linesFor(template.advice, items, MEDICINES)
    soapNotes.push({
      id: noteId,
      patientId: a.patientId,
      doctorId: a.doctorId,
      appointmentId: a.id,
      date: a.date,
      vitals,
      subjective: { chiefComplaint: template.complaint, historyOfPresentIllness: template.history, reviewOfSystems: '' },
      objective: { generalExam: '', systemicExam: template.exam, investigations: '' },
      assessment: { diagnoses: [template.diagnosis], differentials: '', clinicalImpression: '' },
      plan: { treatment: linesFor(template.plan, items, MEDICINES), investigationsOrdered: '', advice, referral: '', followUpDate },
      signedBy: doctor.name,
      createdAt: stamp,
      updatedAt: stamp,
    })
    if (items.length) {
      prescriptions.push({
        id: `rx_${serial}`,
        rxNumber: `RX-${3100 + serial}`,
        patientId: a.patientId,
        doctorId: a.doctorId,
        clinicId: a.clinicId,
        appointmentId: a.id,
        soapNoteId: noteId,
        date: a.date,
        diagnosis: template.diagnosis,
        items,
        generalAdvice: advice,
        followUpDate,
        createdAt: stamp,
      })
    }
  }

  const bill = (a: Appointment, status: 'Paid' | 'Unpaid') => {
    const doctor = doc(a.doctorId)
    const patient = patients.find((p) => p.id === a.patientId)!
    const n = invoices.length
    invoices.push({
      id: `inv_${n}`,
      number: `INV-${5200 + n}`,
      patientId: a.patientId,
      doctorId: a.doctorId,
      appointmentId: a.id,
      date: a.date,
      items: [{ label: `${VISIT_TYPE_LABEL[a.visitType]}, ${doctor.specialty.toLowerCase()}`, amount: doctor.consultationFee + VISIT_TYPES[a.visitType].feeDelta }],
      discounted: age(patient) >= 60,
      hmo: n % 5 === 2 ? 500 : 0,
      status,
      ...(status === 'Paid'
        ? { method: (['Cash', 'GCash', 'Card'] as const)[n % 3], paidAt: at(a.date, a.end, 6) }
        : {}),
    })
  }

  const add = (
    doctorId: string,
    patient: Patient,
    date: string,
    start: string,
    visitType: VisitType,
    reason: string,
    status: AppointmentStatus,
    extra: Partial<Appointment> = {},
  ) => {
    const doctor = doc(doctorId)
    const window = (doctor.schedule[fromISODate(date).getDay()] ?? [])[0]
    const id = `apt_${appointments.length + 1}`
    const a: Appointment = {
      id,
      patientId: patient.id,
      doctorId,
      clinicId: window?.clinicId ?? CLINICS[0].id,
      date,
      start,
      end: minutesToTime(timeToMinutes(start) + VISIT_TYPES[visitType].minutes),
      visitType,
      reason,
      status,
      channel: (['Booking page', 'Phone', 'Front desk'] as const)[appointments.length % 3],
      createdAt: at(day(-3 - (appointments.length % 9)), '14:20'),
      ...extra,
    }
    if (['Waiting', 'In Consultation', 'Completed'].includes(status)) {
      a.queueToken = token(a.clinicId, date)
      a.checkedInAt ??= at(date, start, -11)
    }
    if (status === 'In Consultation' || status === 'Completed') a.consultStartedAt ??= at(date, start, 2)
    if (status === 'Completed') a.completedAt ??= at(date, a.end, 1)
    appointments.push(a)
    return a
  }

  /* ---- Long histories, so a few charts show a real trend ---- */
  const past = (last: string, doctorId: string, daysAgo: number, templateId: string, vitals: Partial<Vitals>) =>
    writeNote(
      { patientId: P(last).id, doctorId, date: day(-daysAgo), start: '10:00', clinicId: CLINICS[0].id },
      templateById(templateId)!,
      vitalsFor(P(last), rand, vitals),
    )
  const bp = (bpSystolic: string, bpDiastolic: string, weightKg: string, pulse: string) => ({ bpSystolic, bpDiastolic, weightKg, pulse })
  past('Mendoza', 'doc_santos', 300, 'bp', bp('164', '102', '86', '88'))
  past('Mendoza', 'doc_santos', 258, 'bp', bp('156', '98', '85', '84'))
  past('Mendoza', 'doc_santos', 205, 'bp', bp('150', '94', '84', '82'))
  past('Mendoza', 'doc_santos', 151, 'bp', bp('144', '92', '82', '80'))
  past('Mendoza', 'doc_santos', 96, 'bp', bp('140', '88', '81', '76'))
  past('Mendoza', 'doc_santos', 28, 'bp', bp('134', '84', '79', '74'))
  past('Villanueva', 'doc_delacruz', 270, 'diabetes', bp('146', '88', '74', '80'))
  past('Villanueva', 'doc_delacruz', 180, 'diabetes', bp('142', '86', '73', '78'))
  past('Villanueva', 'doc_delacruz', 91, 'diabetes', bp('136', '82', '71', '76'))
  past('Villanueva', 'doc_mehta', 48, 'knee', bp('138', '84', '70', '78'))
  past('Pangilinan', 'doc_santos', 182, 'postpci', bp('138', '86', '80', '78'))
  past('Pangilinan', 'doc_santos', 92, 'postpci', bp('130', '80', '78', '70'))
  past('Navidad', 'doc_lim', 190, 'asthma', { weightKg: '22', heightCm: '117', spo2: '96' })
  past('Navidad', 'doc_lim', 101, 'asthma', { weightKg: '23', heightCm: '119', spo2: '97' })
  past('Navidad', 'doc_lim', 32, 'asthma', { weightKg: '24', heightCm: '120', spo2: '98' })
  past('Aquino', 'doc_reyes', 214, 'cough', bp('112', '72', '56', '74'))
  past('Aquino', 'doc_navarro', 88, 'eczema', bp('110', '70', '57', '72'))
  past('Salonga', 'doc_navarro', 43, 'acne', bp('112', '70', '51', '76'))
  past('Bautista', 'doc_delacruz', 176, 'thyroid', bp('118', '76', '66', '64'))
  past('Tan', 'doc_delacruz', 88, 'diabetes', bp('144', '90', '84', '82'))

  /* ---- Today, at 10:40 in the morning ---- */
  type Slot = [string, string, string, VisitType, string, AppointmentStatus, Partial<Appointment>?]
  const N: VisitType = 'New Consultation'
  const F: VisitType = 'Follow-up'
  const seen = (start: string, waited: number) => ({ checkedInAt: at(today, start, -waited) })
  const plan: Slot[] = [
    ['doc_reyes', 'Santiago', '08:00', F, 'cough', 'Completed'],
    ['doc_reyes', 'Baluyut', '08:30', N, 'acidity', 'Completed'],
    ['doc_reyes', 'Lopez', '09:15', F, 'cough', 'Completed'],
    ['doc_reyes', 'Guevarra', '09:45', N, 'cough', 'Completed'],
    ['doc_reyes', 'Aquino', '10:45', N, 'tonsillitis', 'Confirmed'],
    ['doc_reyes', 'Espino', '11:15', F, 'cough', 'Confirmed'],
    ['doc_reyes', 'Lacson', '11:30', N, 'cough', 'Scheduled'],
    ['doc_reyes', 'Tiglao', '13:15', N, 'cough', 'Confirmed'],
    ['doc_reyes', 'Fernando', '14:00', F, 'acidity', 'Confirmed'],
    ['doc_reyes', 'Buan', '15:00', N, 'cough', 'Scheduled'],
    ['doc_santos', 'Dizon', '09:00', F, 'postpci', 'Completed'],
    ['doc_santos', 'Lumanlan', '09:30', F, 'bp', 'Completed'],
    ['doc_santos', 'Garcia', '10:00', N, 'palpitations', 'No Show'],
    ['doc_santos', 'Pangilinan', '10:30', F, 'postpci', 'In Consultation', { ...seen('10:30', 14), consultStartedAt: at(today, '10:31') }],
    ['doc_santos', 'Mendoza', '10:45', F, 'bp', 'Waiting', { checkedInAt: at(today, '10:27') }],
    ['doc_santos', 'Soriano', '11:15', N, 'palpitations', 'Confirmed'],
    ['doc_santos', 'Sison', '12:00', F, 'bp', 'Confirmed'],
    ['doc_santos', 'Pabalan', '14:00', N, 'bp', 'Confirmed'],
    ['doc_santos', 'Castillo', '15:00', F, 'bp', 'Scheduled'],
    ['doc_lim', 'Torres', '08:30', N, 'wellchild', 'Completed'],
    ['doc_lim', 'Aguilar', '09:15', F, 'gastro', 'Completed'],
    ['doc_lim', 'Magno', '09:45', N, 'wellchild', 'Completed'],
    ['doc_lim', 'Ramirez', '10:30', N, 'gastro', 'In Consultation', { ...seen('10:30', 9), consultStartedAt: at(today, '10:33') }],
    ['doc_lim', 'Navidad', '11:00', F, 'asthma', 'Waiting', { checkedInAt: at(today, '10:35') }],
    ['doc_lim', 'Policarpio', '11:30', N, 'wellchild', 'Confirmed'],
    ['doc_lim', 'Vergara', '13:30', F, 'gastro', 'Confirmed'],
    ['doc_lim', 'Marquez', '14:15', N, 'wellchild', 'Confirmed'],
    ['doc_mehta', 'Villanueva', '10:00', F, 'knee', 'Completed'],
    ['doc_mehta', 'Tolentino', '10:15', N, 'sprain', 'In Consultation', { ...seen('10:15', 16), consultStartedAt: at(today, '10:22') }],
    ['doc_mehta', 'Cortez', '11:00', N, 'knee', 'Waiting', { checkedInAt: at(today, '10:38') }],
    ['doc_mehta', 'Yap', '12:00', 'Procedure', 'back', 'Confirmed'],
    ['doc_mehta', 'Sarmiento', '14:30', N, 'back', 'Confirmed'],
    ['doc_mehta', 'Lacson', '15:30', F, 'sprain', 'Scheduled'],
    ['doc_navarro', 'Rivera', '09:00', F, 'acne', 'Completed'],
    ['doc_navarro', 'Ocampo', '09:30', 'Procedure', 'eczema', 'Completed'],
    ['doc_navarro', 'Salonga', '10:30', F, 'acne', 'In Consultation', { ...seen('10:30', 12), consultStartedAt: at(today, '10:34') }],
    ['doc_navarro', 'Manalo', '11:00', N, 'eczema', 'Confirmed'],
    ['doc_navarro', 'Garcia', '11:45', 'Teleconsult', 'acne', 'Confirmed'],
    ['doc_navarro', 'Soriano', '13:45', 'Procedure', 'acne', 'Confirmed'],
    ['doc_navarro', 'Pineda', '15:15', N, 'eczema', 'Cancelled', { cancelledReason: 'Patient is travelling' }],
    ['doc_delacruz', 'David', '08:30', F, 'diabetes', 'Completed'],
    ['doc_delacruz', 'Bautista', '09:15', F, 'thyroid', 'Completed'],
    ['doc_delacruz', 'Pineda', '09:45', N, 'thyroid', 'Completed'],
    ['doc_delacruz', 'Roxas', '10:30', F, 'diabetes', 'In Consultation', { ...seen('10:30', 8), consultStartedAt: at(today, '10:36') }],
    ['doc_delacruz', 'Lagman', '11:15', N, 'diabetes', 'Confirmed'],
    ['doc_delacruz', 'Tan', '13:30', F, 'diabetes', 'Confirmed'],
  ]
  let guideAppointmentId = ''
  const lateBills = new Set(['Villanueva', 'Magno'])
  for (const [doctorId, last, start, type, templateId, status, extra] of plan) {
    const template = templateById(templateId)!
    const patient = P(last)
    const condition = CONDITION[templateId]
    if (condition && !patient.chronicConditions.includes(condition))
      patient.chronicConditions = [...patient.chronicConditions, condition]
    const a = add(doctorId, patient, today, start, type, template.complaint, status, extra)
    if (last === 'Aquino') guideAppointmentId = a.id
    if (status === 'Completed') {
      const before = soapNotes.filter((n) => n.patientId === patient.id).pop()?.vitals
      const steady = before ? { weightKg: before.weightKg, heightCm: before.heightCm } : {}
      writeNote(a, template, vitalsFor(patient, rand, last === 'Villanueva' ? bp('134', '82', '70', '76') : steady))
      bill(a, lateBills.has(last) ? 'Unpaid' : 'Paid')
    }
  }

  /* ---- The days around it ---- */
  // Each of these patients has one problem and one doctor, so every chart
  // reads as a sensible story instead of a random pile of diagnoses.
  const taken = new Set(patients.map((p) => `${p.firstName} ${p.lastName}`))
  const newcomer = (template: VisitTemplate): Patient => {
    const child = template.specialty === 'Pediatrics'
    let first = ''
    let last = ''
    let female = true
    do {
      female = rand() < 0.55
      const names = child ? (female ? GIRLS : BOYS) : female ? WOMEN : MEN
      first = names[Math.floor(rand() * names.length)]
      last = SURNAMES[Math.floor(rand() * SURNAMES.length)]
    } while (taken.has(`${first} ${last}`))
    taken.add(`${first} ${last}`)
    const i = patients.length
    const [young, old] = child ? [2, 12] : (AGES[template.id] ?? [21, 58])
    const condition = CONDITION[template.id]
    const patient: Patient = {
      id: `pat_${i + 1}`,
      mrn: `P-${20410 + i * 13}`,
      firstName: first,
      lastName: last,
      dob: toISODate(addDays(now(), -Math.round((young + rand() * (old - young)) * 365.25))),
      gender: female ? 'Female' : 'Male',
      phone: sampleNumber(101 + i),
      email: `${first}.${last}`.toLowerCase().replace(/\s/g, '') + '@example.com',
      address: TOWNS[i % TOWNS.length],
      bloodGroup: ['O+', 'A+', 'B+', 'O+', 'AB+', 'O-'][i % 6],
      allergies: rand() < 0.09 ? [['Shellfish', 'Peanuts', 'Dust mites', 'Sulfa drugs'][i % 4]] : [],
      chronicConditions: condition ? [condition] : [],
      emergencyContact: `${child ? 'Parent' : 'Family'}, ${sampleNumber(5001 + i)}`,
      registeredAt: addDays(now(), -Math.round(5 + rand() * 900)).toISOString(),
    }
    patients.push(patient)
    return patient
  }
  const returning = new Map<string, { patient: Patient; template: VisitTemplate }[]>()

  for (let offset = -4; offset <= 12; offset += 1) {
    if (offset === 0) continue
    const date = day(offset)
    for (const doctor of doctors) {
      const options = TEMPLATES.filter((t) => t.specialty === doctor.specialty)
      for (const window of doctor.schedule[fromISODate(date).getDay()] ?? []) {
        let cursor = timeToMinutes(window.start)
        const end = timeToMinutes(window.end)
        while (cursor < end) {
          const back = offset > 3 ? returning.get(doctor.id)?.shift() : undefined
          const template = back?.template ?? options[Math.floor(rand() * options.length)]
          const roll = rand()
          const type: VisitType = back ? F : roll < 0.4 ? F : roll < 0.85 ? N : roll < 0.92 ? 'Procedure' : 'Teleconsult'
          const minutes = VISIT_TYPES[type].minutes
          const busy = offset < 0 ? 0.6 : 0.55 - offset * 0.04
          if (rand() > busy || cursor + minutes > end) {
            if (back) returning.get(doctor.id)!.unshift(back)
            cursor += 15
            continue
          }
          const patient = back?.patient ?? newcomer(template)
          const missed = offset < 0 && rand() < 0.06
          const a = add(doctor.id, patient, date, minutesToTime(cursor), type, template.complaint,
            offset < 0 ? (missed ? 'No Show' : 'Completed') : rand() < 0.7 ? 'Confirmed' : 'Scheduled')
          if (offset < 0 && !missed) {
            writeNote(a, template, vitalsFor(patient, rand))
            bill(a, 'Paid')
            if (template.followUpDays && template.followUpDays <= 14)
              returning.set(doctor.id, [...(returning.get(doctor.id) ?? []), { patient, template }])
          }
          cursor += minutes
        }
      }
    }
  }

  const reminderSettings = {
    enabled: true,
    smsEnabled: true,
    emailEnabled: true,
    confirmOnBooking: true,
    remind24h: true,
    remind2h: true,
    followUpReminders: true,
    tickSeconds: 20,
    clinicSenderName: 'ClinicCare',
  }

  const queued = scanForDueReminders({
    appointments, patients, doctors, clinics: CLINICS, soapNotes, prescriptions, existing: [], settings: reminderSettings,
  })
  const { messages } = dispatchDueMessages(queued)
  const notifications = messages.map((m) => (m.status === 'Sent' ? { ...m, sentAt: m.scheduledFor } : m))

  return {
    version: STATE_VERSION,
    clinics: CLINICS,
    doctors,
    patients,
    appointments,
    soapNotes,
    medicines: MEDICINES,
    prescriptions,
    invoices,
    notifications,
    reminderSettings,
    visitTypes: VISIT_TYPES,
    seededOn: today,
    guideAppointmentId,
  }
}

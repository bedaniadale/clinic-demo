import type { Vitals } from '@/types'
import type { TemplateLine } from '@/lib/plan'

/** A note a doctor can drop in and edit, with the usual prescription for it. */
export interface VisitTemplate {
  id: string
  label: string
  specialty: string
  complaint: string
  history: string
  exam: string
  diagnosis: string
  /** Never states how long a medicine is taken: the prescription does, and it can change. */
  plan: TemplateLine[]
  advice: TemplateLine[]
  followUpDays?: number
  rx: { medicineId: string; strength: string; dosage: string; frequency: string; days: number; instructions: string }[]
  vitals?: Partial<Vitals>
}

const rx = (
  medicineId: string,
  strength: string,
  dosage: string,
  frequency: string,
  days: number,
  instructions: string,
) => ({ medicineId, strength, dosage, frequency, days, instructions })

export const TEMPLATES: VisitTemplate[] = [
  {
    id: 'tonsillitis',
    label: 'Sore throat, bacterial',
    specialty: 'Family care',
    complaint: 'Sore throat and fever for 3 days',
    history:
      'Sore throat for three days with fever up to 38.9 °C at home and pain when swallowing. No cough or runny nose. Eating soft food and drinking well.',
    exam: 'Tonsils enlarged and red with white patches on both sides. Tender lymph nodes at the front of the neck. Chest clear.',
    diagnosis: 'Acute bacterial tonsillitis',
    plan: [{ text: 'Antibiotic as prescribed.', needs: /antibiotic/i }, { text: 'Medicine for fever and pain.', needs: /analgesic|nsaid/i }, 'Come back sooner if swallowing or breathing gets harder.'],
    advice: [{ text: 'Finish the whole course of antibiotic even when you feel better.', needs: /antibiotic/i }, 'Rest, warm fluids and salt-water gargles.'],
    followUpDays: 7,
    rx: [
      rx('med_amoxiclav', '625 mg', '1 tablet', 'Every 8 hours', 7, 'After food'),
      rx('med_paracetamol', '500 mg', '1 tablet', 'Every 6 hours', 3, 'For fever or pain'),
    ],
    vitals: { temperature: '38.4', pulse: '96' },
  },
  {
    id: 'cough',
    label: 'Cough and cold',
    specialty: 'Family care',
    complaint: 'Cough and runny nose for 5 days',
    history: 'Dry cough and clear runny nose for five days. No fever since yesterday. No shortness of breath.',
    exam: 'Throat mildly red, no patches. Chest clear with good air entry on both sides.',
    diagnosis: 'Acute viral upper respiratory infection',
    plan: ['Relief of symptoms.', { text: 'No antibiotic needed.', unless: /antibiotic/i }],
    advice: ['Rest and plenty of water. Come back if fever returns or breathing becomes difficult.'],
    rx: [
      rx('med_cetirizine', '10 mg', '1 tablet', 'At bedtime', 5, 'May cause drowsiness'),
      rx('med_paracetamol', '500 mg', '1 tablet', 'When needed', 3, 'For fever or body aches'),
    ],
  },
  {
    id: 'acidity',
    label: 'Acid reflux',
    specialty: 'Family care',
    complaint: 'Heartburn and bloating after meals',
    history: 'Burning pain in the upper belly after meals for a month, worse at night. Drinks three to four coffees a day. No weight loss.',
    exam: 'Mild tenderness in the upper abdomen. No guarding. No mass felt.',
    diagnosis: 'Gastro-oesophageal reflux',
    plan: [{ text: 'Acid blocker as prescribed.', needs: /proton/i }, 'Review symptoms at the next visit.'],
    advice: ['Smaller meals, no food three hours before bed, cut coffee to one cup a day.'],
    followUpDays: 28,
    rx: [rx('med_omeprazole', '20 mg', '1 capsule', 'Once a day', 28, '30 minutes before breakfast')],
  },
  {
    id: 'bp',
    label: 'Blood pressure review',
    specialty: 'Cardiology',
    complaint: 'Blood pressure review',
    history: 'Taking medicine every day without side effects. Home readings are mostly under 135/85. Walking 30 minutes, four days a week.',
    exam: 'Heart sounds normal, no murmur. Lungs clear. No ankle swelling.',
    diagnosis: 'Hypertension, improving',
    plan: [{ text: 'Continue blood pressure medicine as prescribed.', needs: /blood pressure/i }, 'Repeat kidney function and electrolytes in 3 months.'],
    advice: ['Keep salt low and bring the home blood pressure log to the next visit.'],
    followUpDays: 30,
    rx: [rx('med_losartan', '50 mg', '1 tablet', 'Once a day', 30, 'Same time every morning')],
  },
  {
    id: 'postpci',
    label: 'After stent review',
    specialty: 'Cardiology',
    complaint: 'Six-month check after stent',
    history: 'No chest pain or breathlessness since the procedure. Climbs two flights of stairs comfortably. Taking all medicines.',
    exam: 'Pulse regular. Heart sounds normal. Lungs clear. Wrist access site healed.',
    diagnosis: 'Coronary artery disease, stable after stent',
    plan: [{ text: 'Continue the antiplatelet medicine.', needs: /antiplatelet/i }, { text: 'Continue the statin.', needs: /statin\b/i }, 'Lipid profile before the next visit.'],
    advice: [{ text: 'Do not stop these medicines without calling us.', needs: /antiplatelet|statin\b/i }, 'Go to the emergency room for chest pain lasting over 10 minutes.'],
    followUpDays: 90,
    rx: [
      rx('med_clopidogrel', '75 mg', '1 tablet', 'Once a day', 90, 'After breakfast'),
      rx('med_atorvastatin', '40 mg', '1 tablet', 'At bedtime', 90, 'Report unexplained muscle pain'),
    ],
  },
  {
    id: 'palpitations',
    label: 'Palpitations',
    specialty: 'Cardiology',
    complaint: 'Racing heartbeat on and off',
    history: 'Brief episodes of fast heartbeat two to three times a week, lasting under a minute. No fainting. Poor sleep and more coffee lately.',
    exam: 'Pulse regular today. Heart sounds normal. Thyroid not enlarged. ECG shows normal rhythm.',
    diagnosis: 'Palpitations, likely benign',
    plan: ['24-hour heart rhythm monitor, thyroid test and blood count.'],
    advice: ['Cut down coffee and keep a diary of episodes. Seek urgent care if you faint or have chest pain.'],
    followUpDays: 14,
    rx: [],
  },
  {
    id: 'asthma',
    label: 'Child, asthma check',
    specialty: 'Pediatrics',
    complaint: 'Asthma check and inhaler technique',
    history: 'Night cough twice this week. Uses the reliever about once a week. No missed school days. Spacer is not used every time.',
    exam: 'Active and comfortable. Mild wheeze at the end of forced breathing out. Good air entry.',
    diagnosis: 'Mild persistent asthma, partly controlled',
    plan: [{ text: 'Continue the daily controller through a spacer.', needs: /inhaled corticosteroid/i }, 'Technique shown to parent and child.'],
    advice: [{ text: 'Use the spacer every time and rinse the mouth after.', needs: /inhaled corticosteroid/i }, { text: 'Keep the reliever in the school bag.', needs: /bronchodilator/i }],
    followUpDays: 30,
    rx: [
      rx('med_budesonide', '100 mcg', '2 puffs', 'Twice a day', 30, 'Through a spacer, then rinse mouth'),
      rx('med_salbutamol', '100 mcg/puff', '2 puffs', 'When needed', 30, 'For wheeze or cough'),
    ],
  },
  {
    id: 'gastro',
    label: 'Child, stomach flu',
    specialty: 'Pediatrics',
    complaint: 'Loose stools since yesterday',
    history: 'Five loose stools since yesterday, vomited once. Drinking small sips and passing urine. No blood in the stool.',
    exam: 'Alert, moist lips, normal skin turgor. Belly soft with active bowel sounds. No sign of dehydration.',
    diagnosis: 'Acute viral gastroenteritis, no dehydration',
    plan: [{ text: 'Oral rehydration after each loose stool.', needs: /electrolyte/i }, { text: 'Zinc as prescribed.', needs: /zinc/i }, { text: 'No antibiotic needed.', unless: /antibiotic/i }],
    advice: ['Continue normal food. Come back for blood in the stool, repeated vomiting or very little urine.'],
    rx: [
      rx('med_ors', '21.8 g sachet', '1 sachet', 'When needed', 3, 'Dissolve in 1 litre of clean water'),
      rx('med_zinc', '20 mg/5 mL', '5 mL', 'Once a day', 10, 'After food'),
    ],
  },
  {
    id: 'wellchild',
    label: 'Well-child visit',
    specialty: 'Pediatrics',
    complaint: 'Yearly check-up and vaccines',
    history: 'Eating and sleeping well. Doing fine at school. No concerns from the parent.',
    exam: 'Growth on track for age. Heart, chest and belly normal. Vision screening passed.',
    diagnosis: 'Healthy child',
    plan: ['Vaccines updated today. Next check-up in one year.'],
    advice: ['Two hours of screen time a day at most, and sleep before 9 PM on school nights.'],
    rx: [],
  },
  {
    id: 'knee',
    label: 'Knee arthritis',
    specialty: 'Orthopedics',
    complaint: 'Knee pain when using stairs',
    history: 'Right knee pain for six months, worse on stairs and after sitting. Stiff for about 15 minutes in the morning.',
    exam: 'Mild swelling and crackling with movement. Full extension, bending slightly limited. Joint is stable.',
    diagnosis: 'Osteoarthritis of the right knee',
    plan: [{ text: 'Gel on the knee for pain.', needs: /topical nsaid/i }, { text: 'Medicine for pain as prescribed.', needs: /analgesic|(?<!topical )nsaid/i }, 'Physical therapy twice a week.'],
    advice: ['Low-impact exercise such as swimming or cycling. Losing even 5 kg eases the load on the knee.'],
    followUpDays: 42,
    rx: [
      rx('med_diclofenac_gel', '1.16% w/w', 'Thin layer', '3 times a day', 14, 'On the knee, do not cover'),
      rx('med_paracetamol', '650 mg', '1 tablet', 'When needed', 10, 'For pain'),
    ],
  },
  {
    id: 'sprain',
    label: 'Ankle sprain',
    specialty: 'Orthopedics',
    complaint: 'Twisted ankle playing basketball',
    history: 'Landed on another player’s foot two days ago. Swelling on the outer ankle. Can walk with a limp.',
    exam: 'Swelling and bruising over the outer ligament. No bone tenderness. Can take four steps.',
    diagnosis: 'Lateral ankle sprain, grade 1',
    plan: ['Ankle brace until the next visit. X-ray not needed today.', { text: 'Medicine for pain as prescribed.', needs: /analgesic|nsaid/i }],
    advice: ['Rest, ice for 15 minutes four times a day, compression and elevation. Start balance exercises next week.'],
    followUpDays: 14,
    rx: [rx('med_ibuprofen', '400 mg', '1 tablet', '3 times a day', 5, 'After food')],
  },
  {
    id: 'back',
    label: 'Low back pain',
    specialty: 'Orthopedics',
    complaint: 'Lower back pain for two weeks',
    history: 'Started after lifting boxes. Pain stays in the lower back and eases with rest. No leg numbness, normal bladder and bowel.',
    exam: 'Muscle spasm on both sides of the lower spine. Straight leg raise negative. Strength and reflexes normal.',
    diagnosis: 'Mechanical low back pain',
    plan: [{ text: 'Medicine for pain as prescribed.', needs: /analgesic|nsaid/i }, 'Daily stretching program.'],
    advice: ['Keep moving and avoid bed rest. Lift with the knees, not the back.'],
    followUpDays: 14,
    rx: [rx('med_ibuprofen', '400 mg', '1 tablet', 'Twice a day', 5, 'After food')],
  },
  {
    id: 'acne',
    label: 'Acne review',
    specialty: 'Dermatology',
    complaint: 'Acne treatment review',
    history: 'Fewer new spots after six weeks of treatment. Mild dryness around the mouth. Using sunscreen most days.',
    exam: 'Scattered small spots on cheeks and jaw. No cysts. A few flat marks from healed spots.',
    diagnosis: 'Acne, mild to moderate, responding',
    plan: [{ text: 'Continue the night gel.', needs: /adapalene/i }, { text: 'Add a morning gel.', needs: /benzoyl/i }, 'Review skin at the next visit.'],
    advice: ['Gentle cleanser twice a day and sunscreen every morning. Do not squeeze spots.'],
    followUpDays: 42,
    rx: [
      rx('med_adapalene', '0.1% gel', 'Thin layer', 'At bedtime', 42, 'On clean, dry skin'),
      rx('med_benzoyl', '2.5% gel', 'Thin layer', 'Once a day', 42, 'In the morning'),
    ],
  },
  {
    id: 'eczema',
    label: 'Eczema flare',
    specialty: 'Dermatology',
    complaint: 'Itchy rash on both arms',
    history: 'Itchy patches inside both elbows for three weeks, worse in hot weather. Had similar rashes as a child.',
    exam: 'Dry, red, slightly thickened patches in both elbow folds. No sign of infection.',
    diagnosis: 'Atopic dermatitis, flare',
    plan: [{ text: 'Steroid cream on the rash only, as prescribed.', needs: /corticosteroid/i }, 'Moisturizer every day, also after the rash clears.'],
    advice: ['Moisturize within three minutes of bathing. Use mild, unscented soap.'],
    followUpDays: 21,
    rx: [
      rx('med_mometasone', '0.1% cream', 'Thin layer', 'Once a day', 7, 'On the rash only'),
      rx('med_cetirizine', '10 mg', '1 tablet', 'At bedtime', 7, 'For itching'),
    ],
  },
  {
    id: 'diabetes',
    label: 'Diabetes review',
    specialty: 'Endocrinology',
    complaint: 'Diabetes review with lab results',
    history: 'Morning sugars between 6.5 and 7.4 mmol/L. No low-sugar episodes. Walking most evenings and eating less rice.',
    exam: 'Feet: skin intact, pulses present, feeling normal. HbA1c 7.2%, down from 8.1%.',
    diagnosis: 'Type 2 diabetes, improving control',
    plan: [{ text: 'Continue metformin.', needs: /metformin/i }, 'Repeat HbA1c in 3 months. Yearly eye check due.'],
    advice: ['Check feet daily. Keep rice to one cup per meal.'],
    followUpDays: 90,
    rx: [rx('med_metformin', '500 mg', '1 tablet', 'Twice a day', 90, 'After food')],
  },
  {
    id: 'thyroid',
    label: 'Thyroid review',
    specialty: 'Endocrinology',
    complaint: 'Thyroid test results',
    history: 'More energy since the last dose change. Weight steady. Takes the tablet before breakfast every day.',
    exam: 'Thyroid not enlarged. Pulse regular. TSH 2.8, within the normal range.',
    diagnosis: 'Hypothyroidism, well controlled',
    plan: [{ text: 'Continue thyroid medicine as prescribed.', needs: /thyroid/i }, 'Repeat TSH in 6 months.'],
    advice: [{ text: 'Take the tablet on an empty stomach, 30 minutes before food or coffee.', needs: /thyroid/i }],
    followUpDays: 180,
    rx: [rx('med_levothyroxine', '50 mcg', '1 tablet', 'Once a day', 90, 'Empty stomach')],
  },
]

export const templateById = (id: string) => TEMPLATES.find((template) => template.id === id)

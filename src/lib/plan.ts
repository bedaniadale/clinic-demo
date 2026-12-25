import type { Medicine, PrescriptionItem } from '@/types'

/** A sentence in a template. `needs` keeps it only while such a medicine is prescribed, `unless` only while none is. */
export type TemplateLine = string | { text: string; needs?: RegExp; unless?: RegExp }

const describe = (item: Pick<PrescriptionItem, 'medicineId' | 'genericName'>, medicines: Medicine[]) =>
  `${item.genericName} ${medicines.find((m) => m.id === item.medicineId)?.category ?? ''}`

export const linesFor = (lines: TemplateLine[], items: PrescriptionItem[], medicines: Medicine[]) =>
  lines
    .filter((line) => {
      if (typeof line === 'string') return true
      const has = (kind: RegExp) => items.some((item) => kind.test(describe(item, medicines)))
      return (!line.needs || has(line.needs)) && !(line.unless && has(line.unless))
    })
    .map((line) => (typeof line === 'string' ? line : line.text))
    .join(' ')

/*
 * The plan check. It reads the text once from left to right, remembering which medicine the
 * sentence is about. A length, strength or "how often" belongs to that medicine only while
 * nothing but plain dosing words stand between them. Any other word ("rest", "gargle", "off")
 * ends the link, so when the meaning is unclear nothing is reported.
 */

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen']
const NUM = `(?:\\d+(?:\\.\\d+)?|${NUMBERS.slice(1).reverse().join('|')})`
const toNumber = (text: string) => (/^an?$/i.test(text) ? 1 : /^\d/.test(text) ? Number(text) : NUMBERS.indexOf(text.toLowerCase()))
const at = (source: string) => new RegExp(source, 'iy')

const RANGE = `(${NUM})(?:\\s*(?:-|to|or)\\s*(${NUM}))?`
const LENGTH = at(`${RANGE}[\\s-]*(days?|d|weeks?|wks?|w|months?|mos?)\\b(?!\\s*\\/)`)
const A_WHILE = at('(an?)\\s+(week|month|fortnight)\\b')
const FORTNIGHT = at('(?:one\\s+)?(fortnight)\\b')
const STRENGTH = at('(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)\\s*(mg|milligrams?|mcg|µg|ug|micrograms?|g|gm|grams?|iu|units?|%)(?![a-z])(\\s*\\/\\s*[a-z\\d]+)?')
const TIMES = at(`(once|twice|thrice|(?:${NUM})\\s*(?:x|times?))\\s*(?:an?\\s+|per\\s+|each\\s+|every\\s+|\\/\\s*)?(day|daily|week|weekly)\\b`)
const EVERY = at(`(?:every|each|q)\\s*(${NUM})(?:\\s*(?:-|to)\\s*(${NUM}))?\\s*(?:hours?|hrs?|hourly|h)\\b`)
const LATIN = at('(b\\.?i\\.?d|t\\.?i\\.?d|q\\.?i\\.?d|t\\.?d\\.?s|q\\.?d\\.?s|b\\.?d|o\\.?d)\\b\\.?')
const LATIN_TIMES: Record<string, number> = { od: 1, bd: 2, bid: 2, tid: 3, tds: 3, qid: 4, qds: 4 }

/** Just before a time, these make it a date or an interval and not a course: "in 7 days", "every 2 weeks". */
const NOT_A_COURSE = /\b(in|after|every|each|within|before|past|last|than|until|next|first|by|per|day|days|week|weeks|month|months)\s*$/i
const NOT_A_COURSE_AFTER = /^\s*(ago|before|later|earlier|old|apart|a week|per week|each week|every week|off)\b/i

/** Words that can stand between a medicine and its dose without changing the subject. */
const PLAIN = new Set(
  ('a an the this that these it its them for of with by to be is are at as on and then plus or only just also total up now today from start starting starts ' +
    'take taken taking give given use used using apply applied continue continued begin beginning prescribed directed usual same new oral orally mouth ' +
    'tablet tablets tab tabs capsule capsules cap caps pill pills puff puffs drop drops dose doses dosage syrup cream gel ointment inhaler spoon spoons ml sachet sachets ' +
    'course full whole complete finish treatment once daily day morning evening night nightly bedtime noon breakfast lunch dinner meal meals food milk water empty stomach ' +
    'before after x each every per prn needed when patient she he they will must one two three four five six seven eight nine ten').split(' '),
)
const NEGATIVE = new Set(
  ('no not never stop stops stopped stopping avoid avoids avoided avoiding without allergy allergic allergies intolerant intolerance reaction reacted reacts rash ' +
    'previous previously already discontinue discontinued hold withhold withheld instead unlike off finished completed failed tried took had was were ' +
    'consider discuss may might could would should history cannot switch switched switching change changed changing replace replaced replacing').split(' '),
)
const CONDITION = /\b(if|unless|in case|should)\b/i
const POSITIVE = new Set('start starts take give begin continue use prescribe prescribed add apply'.split(' '))
const SWITCH = /^(switch|change|replac)/
const NEGATED_AFTER =
  /^[^.;!?,\n]{0,24}?\b(stopped|avoided|discontinued|withheld|finished|completed|failed|caused|causes|allergy|allergic|allergies|intolerance|reaction|contraindicated|resistance|levels?|not|never|if|unless)\b/i

/** Words that also mean a food, a nutrient or a blood test. Only read as a medicine when a dose follows. */
const EVERYDAY = /^(oral|vitamin|folic|calcium|zinc|insulin|ferrous)$/
const CLASSES: { word: string; category: RegExp; name?: string }[] = [
  { word: 'antibiotics?', category: /antibiotic/i, name: 'an antibiotic' },
  { word: 'steroids?', category: /cortico/i, name: 'a steroid' },
  { word: 'acid blockers?', category: /proton/i, name: 'an acid blocker' },
  { word: 'statins?', category: /statin/i, name: 'a statin' },
  { word: 'pain relief|painkillers?|pain relievers?', category: /analgesic|nsaid/i },
]

interface Name {
  pattern: RegExp
  word: string
  everyday: boolean
}
/** "Amoxicillin + Clavulanic acid" can be called amoxicillin, clavulanic acid or both. */
const namesOf = (genericName: string): Name[] =>
  genericName.split('+').map((part) => {
    const [first, ...rest] = part.trim().toLowerCase().split(/\s+/)
    const tail = rest.map((word) => `(?:\\s+${word})?`).join('')
    const alias = first === 'amoxicillin' ? '(?:co-?amoxiclav|amoxiclav|amoxicillin)' : first
    return { pattern: at(`${alias}${tail}\\b`), word: first, everyday: EVERYDAY.test(first) }
  })

interface Claim {
  kind: 'length' | 'strength' | 'often'
  raw: string
  agrees: (item: PrescriptionItem) => boolean
}

const micrograms = (value: number, unit: string) => {
  const u = unit.toLowerCase()
  if (/^(mcg|µg|ug|microgram)/.test(u)) return { kind: 'weight', value }
  if (/^(mg|milligram)/.test(u)) return { kind: 'weight', value: value * 1000 }
  if (/^g/.test(u)) return { kind: 'weight', value: value * 1_000_000 }
  return { kind: u === '%' ? '%' : 'units', value }
}
const strengthsOf = (text: string) =>
  [...text.matchAll(/(\d+(?:\.\d+)?)\s*(mg|mcg|g|iu|%)(?![a-z])/gi)].map(([, value, unit]) => micrograms(Number(value), unit))
const COUNT = `(${NUM})\\s*(?:tablets?|tabs?|capsules?|caps?|puffs?|pills?)\\b`

/** How many times a day the prescription says, or undefined when that varies. */
function perDay(frequency: string) {
  if (/bedtime|once a day/i.test(frequency)) return 1
  if (/twice/i.test(frequency)) return 2
  const hours = /every (\d+) hours/i.exec(frequency)
  if (hours) return 24 / Number(hours[1])
  const times = /(\d+) times a day/i.exec(frequency)
  if (times) return Number(times[1])
  return /once a week/i.test(frequency) ? 1 / 7 : undefined
}

function lengthClaim(raw: string, low: number, high: number, unit: string): Claim {
  const u = unit.toLowerCase()
  const [min, max] = u.startsWith('m') ? [28, 31] : u.startsWith('w') ? [7, 7] : u === 'fortnight' ? [14, 14] : [1, 1]
  return { kind: 'length', raw, agrees: (item) => !item.durationDays || (item.durationDays >= low * min && item.durationDays <= high * max) }
}

function strengthClaim(raw: string, amount: string, unit: string, count: number): Claim {
  const said = micrograms(Number(amount.replace(/,/g, '')), unit)
  return {
    kind: 'strength',
    raw,
    agrees: (item) => {
      const listed = strengthsOf(item.strength).filter((s) => s.kind === said.kind)
      if (!listed.length) return true
      const each = Number(/^\d+/.exec(item.dosage)?.[0] ?? 1)
      // 5 mL of a "125 mg/5 mL" syrup is one measure.
      const measure = /\/\s*(\d+) ?mL/i.exec(item.strength)
      const units = measure ? each / Number(measure[1]) : each
      const daily = units * (perDay(item.frequency) ?? 1)
      const same = (a: number, b: number) => Math.abs(a - b) < 0.001 * b
      return listed.some((s) => same(said.value, s.value) || same(said.value * count, s.value * units) || same(said.value * count, s.value * daily))
    },
  }
}

const oftenClaim = (raw: string, low: number, high = low): Claim => ({
  kind: 'often',
  raw,
  agrees: (item) => {
    const listed = perDay(item.frequency)
    return listed === undefined || (listed >= low - 0.01 && listed <= high + 0.01)
  },
})

function match(pattern: RegExp, text: string, index: number) {
  pattern.lastIndex = index
  return pattern.exec(text)
}

function claimAt(text: string, i: number): (Claim & { length: number; skip?: boolean }) | undefined {
  let m = match(TIMES, text, i)
  if (m) {
    const count = /^once/i.test(m[1]) ? 1 : /^twice/i.test(m[1]) ? 2 : /^thrice/i.test(m[1]) ? 3 : toNumber(m[1].replace(/\s*(x|times?)$/i, ''))
    return { ...oftenClaim(m[0], /^week/i.test(m[2]) ? count / 7 : count), length: m[0].length }
  }
  m = match(EVERY, text, i)
  if (m) return { ...oftenClaim(m[0], 24 / toNumber(m[2] ?? m[1]), 24 / toNumber(m[1])), length: m[0].length }
  m = match(LATIN, text, i)
  if (m) return { ...oftenClaim(m[0], LATIN_TIMES[m[1].toLowerCase().replace(/\./g, '')]), length: m[0].length }
  m = match(STRENGTH, text, i)
  if (m) {
    const after = match(at(`\\s*[,x×]?\\s*${COUNT}`), text, i + m[0].length)
    const before = new RegExp(`${COUNT}\\s*(?:of\\s*)?$`, 'i').exec(text.slice(0, i))
    const count = toNumber(after?.[1] ?? before?.[1] ?? '1')
    return { ...strengthClaim(m[0], m[1], m[2], count), length: m[0].length, skip: Boolean(m[3]) && !/\/\s*(\d|ml|puff|tab|cap|dose)/i.test(m[3]) }
  }
  m = match(LENGTH, text, i) ?? match(A_WHILE, text, i) ?? match(FORTNIGHT, text, i)
  if (!m) return undefined
  const [low, high, unit] = m.length === 4 ? [toNumber(m[1]), toNumber(m[2] ?? m[1]), m[3]] : [1, 1, m[m.length - 1]]
  const before = text.slice(0, i)
  const skip =
    NOT_A_COURSE.test(before) ||
    NOT_A_COURSE_AFTER.test(text.slice(i + m[0].length)) ||
    // "one tablet a week" is how often, "for a week" is how long.
    (/^a/i.test(m[0]) && !/\b(for|x|course of)\s*$/i.test(before) && !/^('s)?\s+(course\s+)?of\b/i.test(text.slice(i + m[0].length)))
  return { ...lengthClaim(m[0], low, high, unit), length: m[0].length, skip }
}

export interface PlanContext {
  /** Generic names this patient has been given before and can safely go on taking. */
  before?: string[]
  /** Says what the patient is allergic to when this medicine is one of them. */
  allergyTo?: (medicine: Medicine) => string | undefined
}

/** Finds where free text disagrees with the medicines on the prescription. */
export function planProblem(text: string, items: PrescriptionItem[], medicines: Medicine[], context: PlanContext = {}): string | undefined {
  const source = text.replace(/[’‘]/g, "'").replace(/[–—]/g, '-').replace(/×/g, 'x')
  const known = medicines.flatMap((medicine) => namesOf(medicine.genericName).map((name) => ({ ...name, medicine })))
  const itemsNamed = (word: string) => items.filter((item) => namesOf(item.genericName).some((name) => name.word === word))

  /** The medicine at this spot: what it is called and which prescribed lines it can mean. */
  const mentionAt = (i: number) => {
    const found = known
      .map((name) => ({ name, m: match(name.pattern, source, i) }))
      .filter((f) => f.m)
      .sort((a, b) => b.m![0].length - a.m![0].length)[0]
    if (found) return { word: found.name.word, length: found.m![0].length, items: itemsNamed(found.name.word), medicine: found.name.medicine, everyday: found.name.everyday, kind: undefined }
    for (const c of CLASSES) {
      const m = match(at(`(?:${c.word})\\b`), source, i)
      if (m) return { word: m[0], length: m[0].length, items: items.filter((item) => c.category.test(describe(item, medicines))), medicine: undefined, everyday: false, kind: c }
    }
  }
  const sentenceEnd = (i: number) => {
    const end = source.slice(i).search(/[.;!?](?=\s|$)|\n/)
    return end < 0 ? source.length : i + end
  }
  /** Is everything up to the next comma or full stop dosing talk? If not, it is about something else. */
  const plainAhead = (i: number) => {
    for (let j = i; j < source.length; ) {
      if (/[,;!?\n]/.test(source[j]) || (source[j] === '.' && !/\S/.test(source[j + 1] ?? ' '))) return true
      const claim = claimAt(source, j)
      const word = match(/[\p{L}']+/uy, source, j)
      if (claim) j += claim.length
      else if (word) {
        if (/^(and|then|plus|but)$/i.test(word[0])) return true
        if (!PLAIN.has(word[0].toLowerCase())) return false
        j += word[0].length
      } else j += 1
    }
    return true
  }

  const problems: string[] = []
  const wrong = new Map<PrescriptionItem, string[]>()
  let subject: PrescriptionItem[] | null = null
  let grouping = false // only "and" or a comma since the last medicine
  let hasStrength = false
  let crossed = false // a comma, "and" or full stop since the medicine
  let negative: string | null = null
  let boundary = false // a comma or "and" since the negative word
  let conditional = CONDITION.test(source.slice(0, sentenceEnd(0)))

  const attach = (claim: Claim, to: PrescriptionItem[]) => {
    if (!to.length || to.some(claim.agrees)) return
    wrong.set(to[0], [...(wrong.get(to[0]) ?? []), claim.kind === 'length' ? `for ${claim.raw}` : claim.raw])
  }

  for (let i = 0; i < source.length; ) {
    const inWord = i > 0 && /[\p{L}\p{N}]/u.test(source[i - 1]) && /[\p{L}\p{N}]/u.test(source[i])
    const mention = inWord ? undefined : mentionAt(i)
    if (mention) {
      const after = source.slice(i + mention.length, sentenceEnd(i))
      const denied = Boolean(negative) || NEGATED_AFTER.test(after)
      if (denied) subject = null
      else if (mention.items.length) subject = grouping && subject ? [...subject, ...mention.items] : mention.items
      else {
        subject = null
        const { medicine, kind } = mention
        const allergy = medicine && context.allergyTo?.(medicine)
        const goingOn = /\b(continue|keep|maintain|still|resume)\b[^.;!?\n]*$/i.test(source.slice(0, i))
        const familiar = medicine && !allergy && goingOn && context.before?.some((name) => namesOf(name).some((n) => n.word === mention.word))
        const dosed = Boolean(claimAt(source, i + mention.length + (/^\s+(for\s+)?/.exec(after)?.[0].length ?? 0)))
        if (!conditional && !familiar && (!mention.everyday || dosed)) {
          if (medicine) problems.push(`This mentions ${mention.word}, which is not on the prescription.${allergy ? ` The patient is allergic to ${allergy}.` : ''}`)
          else if (kind?.name) problems.push(`This mentions ${kind.name}, but none is on the prescription.`)
        }
      }
      grouping = true
      crossed = hasStrength = false
      i += mention.length
      continue
    }

    const claim = inWord ? undefined : claimAt(source, i)
    if (claim) {
      const next = i + claim.length
      // "7 days of azithromycin", "250 mg azithromycin": the dose comes first.
      const lead = match(claim.kind === 'length' ? /('s?)?\s+(course\s+|treatment\s+|supply\s+)?(of\s+)(oral\s+|the\s+)?/iy : /\s+(tablets?\s+|capsules?\s+)?(of\s+)?(oral\s+)?/iy, source, next)
      const ahead = lead && (claim.kind === 'length' || lead[2] || !subject || hasStrength) ? mentionAt(next + lead[0].length) : undefined
      if (!claim.skip && !negative) {
        if (ahead) attach(claim, ahead.items)
        else if (subject && (!crossed || plainAhead(next))) attach(claim, subject)
        else if (subject) subject = null
      }
      if (claim.kind === 'strength') hasStrength = true
      grouping = false
      i = next
      continue
    }

    const word = match(/[\p{L}']+/uy, source, i)
    if (word) {
      const w = word[0].toLowerCase()
      if (NEGATIVE.has(w) || /n't$/.test(w)) {
        negative = w
        boundary = false
        subject = null
      } else if (/^(and|then|plus|but)$/.test(w)) crossed = boundary = true
      else if (negative && ((POSITIVE.has(w) && boundary) || (w === 'to' && SWITCH.test(negative)))) negative = null
      if (!PLAIN.has(w)) subject = null
      if (!/^(and|or|plus|with)$/.test(w)) grouping = false
      i += word[0].length
      continue
    }

    const stop = source[i] === '\n' || (/[.;!?]/.test(source[i]) && !/\S/.test(source[i + 1] ?? ' '))
    if (stop) {
      negative = null
      crossed = true
      grouping = false
      conditional = CONDITION.test(source.slice(i + 1, sentenceEnd(i + 1)))
    } else if (/[,()]/.test(source[i])) crossed = boundary = true
    i += 1
  }

  for (const [item, said] of wrong) {
    const days = `for ${item.durationDays} ${item.durationDays === 1 ? 'day' : 'days'}`
    problems.push(`This says ${[...new Set(said)].join(', ')}, but ${item.genericName.toLowerCase()} is prescribed as ${item.strength}, ${item.frequency.toLowerCase()} ${days}.`)
  }
  return [...new Set(problems)].slice(0, 3).join(' ') || undefined
}

/** Calendar tints, keyed by a doctor's edge colour. `ink` passes AA on `fill`. */
export interface Tint {
  edge: string
  fill: string
  ink: string
  name: string
}

export const TINTS: Tint[] = [
  { name: 'Teal', edge: '#1d8a85', fill: '#d9f0ee', ink: '#0b4744' },
  { name: 'Coral', edge: '#d4574e', fill: '#fde4e1', ink: '#6e1f1a' },
  { name: 'Amber', edge: '#c98a12', fill: '#fdefcf', ink: '#5a3b00' },
  { name: 'Blue', edge: '#3f74d1', fill: '#e0eafc', ink: '#1b3a75' },
  { name: 'Violet', edge: '#8257c9', fill: '#ede5fb', ink: '#41207a' },
  { name: 'Green', edge: '#5a9a36', fill: '#e3f2da', ink: '#2b5012' },
  { name: 'Rose', edge: '#c2477f', fill: '#fbe3ee', ink: '#6b1840' },
  { name: 'Slate', edge: '#5b7083', fill: '#e6ecf1', ink: '#2b3a47' },
]

export const tint = (color: string | undefined): Tint => TINTS.find((t) => t.edge === color) ?? TINTS[7]

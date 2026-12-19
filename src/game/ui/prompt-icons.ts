// SVG path data for the interact prompt's icons, one per kind of action.

export const PROMPT_ICONS: Record<string, string> = {
  talk: '<path d="M4 5 h16 a2 2 0 0 1 2 2 v8 a2 2 0 0 1 -2 2 h-9 l-5 4 v-4 h-2 a2 2 0 0 1 -2 -2 v-8 a2 2 0 0 1 2 -2 Z M8 11 h.01 M12 11 h.01 M16 11 h.01"/>',
  hand: '<path d="M8 13 V5.5 a1.5 1.5 0 0 1 3 0 V11 M11 10.5 V4 a1.5 1.5 0 0 1 3 0 V11 M14 10.5 V5 a1.5 1.5 0 0 1 3 0 V12 M17 9 a1.5 1.5 0 0 1 3 0 V14 c0 4 -3 7 -7 7 c-3 0 -4.5 -1.5 -6.5 -4 L3.5 12.5 a1.6 1.6 0 0 1 2.5 -2 L8 13"/>',
  chest:
    '<path d="M3 10 h18 v10 h-18 Z M3 10 c0 -4 2 -6 9 -6 c7 0 9 2 9 6 M10.5 10 v4 h3 v-4 M3 14 h7.5 M13.5 14 h7.5"/>',
  fish: '<path d="M14 3 v10 a5 5 0 0 1 -10 0 v-2 l3 2 M14 3 a2 2 0 1 1 0.01 0 M17 6 l3 -3"/>',
  horse: '<path d="M6 21 v-6 c0 -4 2 -7 5 -9 l1 -3 l2 3 c3 1 5 3 6 6 l-2 2 l-3 -2 l-2 3 v6 M9 11 c1 -1 2 -1 3 0"/>',
  pray: '<path d="M12 2 C14 7 18 8 16.5 13.5 C15.5 17 13 18.5 12 20 C11 18.5 8.5 17 7.5 13.5 C6 8 10 7 12 2 Z M12 12 c1 2 1.5 3 0 5 c-1.5 -2 -1 -3 0 -5 M4 22 h16"/>',
  read: '<path d="M6 3 h11 a2 2 0 0 1 2 2 v14 a2 2 0 0 1 -2 2 h-11 a2 2 0 0 1 -2 -2 v-14 a2 2 0 0 1 2 -2 Z M8 8 h7 M8 12 h7 M8 16 h4"/>',
  gather: '<path d="M5 19 C5 10 10 5 20 4 C19 14 14 19 5 19 Z M5 19 L13 11 M4 21 l1 -2"/>',
  stairs: '<path d="M3 20 h4 v-4 h4 v-4 h4 v-4 h4 v-4 h2 M3 20 h18"/>',
};

/** Which icon a prompt gets, read from the words in its label. */
export function iconKindForLabel(label: string): string {
  const lowerLabel = label.toLowerCase();
  if (lowerLabel.includes('talk')) return 'talk';
  if (lowerLabel.includes('chest') || lowerLabel.includes('open') || lowerLabel.includes('unlock')) return 'chest';
  if (lowerLabel.includes('fish')) return 'fish';
  if (lowerLabel.includes('mount') || lowerLabel.includes('ride')) return 'horse';
  if (
    lowerLabel.includes('pray') ||
    lowerLabel.includes('kneel') ||
    lowerLabel.includes('altar') ||
    lowerLabel.includes('shrine')
  )
    return 'pray';
  if (lowerLabel.includes('read') || lowerLabel.includes('board') || lowerLabel.includes('sign')) return 'read';
  if (lowerLabel.includes('pick') || lowerLabel.includes('gather')) return 'gather';
  if (lowerLabel.includes('descend') || lowerLabel.includes('climb')) return 'stairs';
  return 'hand';
}

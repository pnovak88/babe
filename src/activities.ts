export const activities = [
  { id: 'feeding', label: { cs: 'Krmení', en: 'Feeding' }, icon: '🍼', color: '#674d9a', tint: '#eee8fa' },
  { id: 'diaper', label: { cs: 'Přebalení', en: 'Diaper change' }, icon: '💧', color: '#276957', tint: '#dff1e8' },
] as const;

export type Activity = typeof activities[number];
export type Entry = { id: number; activity: Activity['id']; at: number };

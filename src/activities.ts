export const activities = [
  { id: 'feeding', unit: 'time', label: { cs: 'Krmení', en: 'Feeding' }, icon: '🍼', color: '#674d9a', tint: '#eee8fa' },
  { id: 'diaper', unit: 'time', label: { cs: 'Přebalení', en: 'Diaper change' }, icon: '💧', color: '#276957', tint: '#dff1e8' },
  { id: 'sleep', unit: 'duration', label: { cs: 'Spánek', en: 'Sleep' }, icon: '🌙', color: '#365891', tint: '#e5edf9' },
] as const;

export type Activity = typeof activities[number];
export type Entry = { id: number; activity: Activity['id']; at: number; endsAt?: number | null };

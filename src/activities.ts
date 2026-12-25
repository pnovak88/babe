export const activities = [
  { id: 'feeding', label: 'Krmení', icon: '🍼', color: '#674d9a', tint: '#eee8fa' },
  { id: 'diaper', label: 'Přebalení', icon: '💧', color: '#276957', tint: '#dff1e8' },
] as const;

export type Activity = typeof activities[number];
export type Entry = { id: number; activity: Activity['id']; at: number };

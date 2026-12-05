export interface WorkshopItem {
  id: string;
  name: string;
  kind: string;
  category: string;
  format: 'webp' | 'pdf' | 'obj' | 'unity3d';
  sets: string[];
  related?: string[];
}

function searchText(text: string): string {
  return text.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function filterWorkshopItems(items: WorkshopItem[], query: string, category: string, set: string): WorkshopItem[] {
  const words = searchText(query).split(' ').filter(Boolean);
  return items.filter(item => {
    if (category && item.category !== category) return false;
    if (set && !item.sets.includes(set)) return false;
    if (!words.length) return true;
    const text = searchText([item.name, item.kind, item.category, item.format, ...item.sets, ...(item.related ?? [])].join(' '));
    return words.every(word => text.includes(word));
  });
}


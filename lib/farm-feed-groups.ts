// Feed is kept per animal group. These are the plain names shown wherever feed stock appears.
const groups: Record<string, string> = { fish: 'Catfish feed', goat: 'Goat and ram feed', ram: 'Goat and ram feed', chicken: 'Chicken feed', turkey: 'Turkey feed', pig: 'Pig feed', cattle: 'Cattle feed', other: 'Other feed' };
const sources: Record<string, string> = { local: 'local', foreign: 'imported' };
export const feedGroupName = (type: string) => groups[type.trim().toLowerCase()] || type;
export const feedSourceName = (source: string | null | undefined) => source ? sources[source.trim().toLowerCase()] || source : 'source not recorded';
export const feedStockLabel = (type: string, source: string | null | undefined) => feedGroupName(type) + ' · ' + feedSourceName(source);
/** "fish (local)" as stored in older store records → "Catfish feed · local". */
export function feedStockLabelFromText(label: string) {
  const m = /^\s*([^()]+?)\s*\(([^()]*)\)\s*$/.exec(label);
  return m ? feedStockLabel(m[1], m[2]) : label;
}

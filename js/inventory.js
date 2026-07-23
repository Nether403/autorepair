/**
 * Basic inventory used only to demonstrate duplication diagnostics.
 */

export function createInventory() {
  /** @type {{ id: string, name: string }[]} */
  const items = [];

  return {
    list() {
      return items.slice();
    },

    count() {
      return items.length;
    },

    hasDuplicates() {
      const seen = new Set();
      for (const item of items) {
        if (seen.has(item.id)) return true;
        seen.add(item.id);
      }
      return false;
    },

    duplicateIds() {
      const counts = new Map();
      for (const item of items) {
        counts.set(item.id, (counts.get(item.id) || 0) + 1);
      }
      return [...counts.entries()].filter(([, n]) => n > 1).map(([id]) => id);
    },

    /**
     * DELIBERATE BUG (item_dupe): appends the same item twice on pickup.
     */
    add(item) {
      const entry = { id: item.id, name: item.name };
      items.push(entry);
      // DELIBERATE BUG: inventory items duplicating on pickup
      items.push({ ...entry });
      return entry;
    },

    /** Corrective path used by diagnostics recovery — not used by gameplay pickup. */
    addClean(item) {
      items.push({ id: item.id, name: item.name });
    },

    dedupe() {
      const seen = new Set();
      const kept = [];
      for (const item of items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        kept.push(item);
      }
      items.length = 0;
      items.push(...kept);
      return kept.length;
    },

    clear() {
      items.length = 0;
    },

    snapshot() {
      return items.map((i) => ({ id: i.id, name: i.name }));
    },
  };
}

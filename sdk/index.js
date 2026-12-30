// Histories are immutable arrays of structured-cloneable snapshots.
// A parent index is the next undo target. Restoring never erases audit events.
export function checkpoint(history, snapshot, limit = 40) {
  if (!Number.isInteger(limit) || limit < 2)
    throw RangeError("Keep at least two checkpoints");
  const parent = snapshot.parent ?? history.length - 1;
  if (!Number.isInteger(parent) || parent < -1 || parent >= history.length)
    throw RangeError("Unknown parent");
  const entries = [
    ...history,
    structuredClone({ ...snapshot, time: snapshot.time ?? Date.now(), parent }),
  ];
  const shift = Math.max(0, entries.length - limit);
  return shift
    ? entries
        .slice(shift)
        .map((x) => ({ ...x, parent: Math.max(-1, x.parent - shift) }))
    : entries;
}
export function inspect(history, index = history.length - 1) {
  if (!Number.isInteger(index) || index < 0 || index >= history.length)
    throw RangeError("Unknown checkpoint");
  return structuredClone(history[index]);
}
export function rewind(history, index = inspect(history).parent, limit = 40) {
  const previous = inspect(history, index);
  return checkpoint(
    history,
    {
      ...previous,
      time: Date.now(),
      parent: previous.parent,
      label: "Undo to " + previous.label,
    },
    limit,
  );
}
export function restore(history, index, limit = 40) {
  const previous = inspect(history, index);
  return checkpoint(
    history,
    {
      ...previous,
      time: Date.now(),
      parent: history.length - 1,
      label: "Restore " + previous.label,
    },
    limit,
  );
}
// Only pass idempotent reads. Selectively retry a failed read with the same key.
export async function readStep(history, key, read) {
  const start = Date.now();
  let entry;
  try {
    const value = await read();
    entry = { key, label: key, status: "ok", value };
  } catch {
    entry = { key, label: key, status: "failed" };
  }
  return checkpoint(history, { ...entry, ms: Date.now() - start });
}

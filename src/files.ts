/** Ranks workspace paths for an `@` mention: file name matches first, then shorter paths. */
export function rankFiles(paths: string[], query: string, limit = 12): string[] {
  const words = query.toLowerCase().split(/[\s/\\]+/).filter(Boolean);
  const score = (path: string): number => {
    const lower = path.toLowerCase(), name = lower.slice(lower.lastIndexOf('/') + 1), last = words.at(-1) ?? '';
    if (!words.every(word => lower.includes(word))) return -1;
    return !last ? 1 : name === last ? 4 : name.startsWith(last) ? 3 : name.includes(last) ? 2 : 1;
  };
  return paths.map(path => ({ path, score: score(path) })).filter(x => x.score >= 0)
    .sort((a, b) => b.score - a.score || a.path.length - b.path.length || a.path.localeCompare(b.path)).slice(0, limit).map(x => x.path);
}

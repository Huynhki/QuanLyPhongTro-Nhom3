export function parsePage(q: any): { page: number; size: number; offset: number } {
  const page = Math.max(1, parseInt(q?.page) || 1), size = Math.min(100, Math.max(1, parseInt(q?.size) || 20));
  return { page, size, offset: (page - 1) * size };
}

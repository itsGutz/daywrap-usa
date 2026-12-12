export const PER_PAGE = 12;
export const pageOf = (url: URL) => Math.min(500, Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1));
export const offsetOf = (page: number) => (page - 1) * PER_PAGE;

// The API answers with at most 1000 rows a request, whatever the limit says
// (max_rows). Sums over money must not stop there: this reads page by page.
// The query needs a fixed order (e.g. by id), or pages overlap.

const PAGE = 1000;

interface Answer<T> {
  data: T[] | null;
  error: { message: string } | null;
}

/** Every row of `page(from, to)` – a query ending in `.order(…).range(from, to)`. */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<Answer<T>>): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return out;
  }
}

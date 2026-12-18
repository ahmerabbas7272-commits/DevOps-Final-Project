import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Keeps list filters and the page number in the address bar, so lists survive
 * a refresh and the back button. Changing a filter returns to page one.
 */
export const useListParams = <K extends string>(keys: readonly K[], pageSize = 10) => {
  const [search, setSearch] = useSearchParams();

  const filters = useMemo(
    () => Object.fromEntries(keys.map((k) => [k, search.get(k) ?? ''])) as Record<K, string>,
    // The key list is a constant at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search],
  );
  const page = Math.max(1, Number(search.get('page')) || 1);

  const update = useCallback(
    (changes: Record<string, string>) =>
      setSearch(
        (old) => {
          const next = new URLSearchParams(old);
          if (!('page' in changes)) next.delete('page');
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      ),
    [setSearch],
  );

  return {
    filters,
    page,
    params: { ...filters, page, pageSize },
    set: (key: K, value: string) => update({ [key]: value }),
    setPage: (value: number) => update({ page: value > 1 ? String(value) : '' }),
    active: Object.values(filters).some(Boolean),
    clear: () => update(Object.fromEntries(keys.map((k) => [k, '']))),
    /** Clears every filter except the ones given. The router does not queue updates, so this is one step. */
    reset: (keep: Partial<Record<K, string>>) => update({ ...Object.fromEntries(keys.map((k) => [k, ''])), ...(keep as Record<string, string>) }),
  };
};

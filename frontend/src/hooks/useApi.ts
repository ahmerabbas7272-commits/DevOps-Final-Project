import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';
import { errorMessage, http } from '../services/api';
import type { Body, PageMeta } from '../types';

interface State<T> {
  key: string | null;
  body?: Body<T>;
  error?: string;
}

/**
 * Loads a URL and keeps it fresh when its parameters change.
 * Earlier data stays on screen while new data loads, and late responses are ignored.
 * Pass null as the URL to wait.
 */
export const useApi = <T>(url: string | null, params?: object) => {
  const [state, setState] = useState<State<T>>({ key: null });
  const [version, setVersion] = useState(0);
  const query = JSON.stringify(params ?? {});
  const key = url && `${url}?${query}#${version}`;

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    http
      .get<Body<T>>(url, { params: JSON.parse(query), signal: controller.signal })
      .then((res) => setState({ key, body: res.data }))
      .catch((error: unknown) => {
        if (!axios.isCancel(error)) setState((old) => ({ key, body: old.body, error: errorMessage(error) }));
      });
    return () => controller.abort();
  }, [url, query, key]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const fetching = key !== null && state.key !== key;
  return {
    body: state.body,
    data: state.body?.data,
    meta: state.body?.meta as PageMeta | undefined,
    error: fetching ? undefined : state.error,
    /** Nothing to show yet. */
    loading: fetching && !state.body,
    /** A request is running, possibly with earlier data still on screen. */
    fetching,
    reload,
  };
};

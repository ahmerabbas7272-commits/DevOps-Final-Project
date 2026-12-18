import axios, { AxiosError } from 'axios';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status = 0,
    public readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Fired when the server says the session is over, so the app can return to the sign-in page. */
export const SESSION_ENDED = 'susms:session-ended';

export const http = axios.create({
  baseURL: '/api',
  // The server requires this header on writes as protection against cross-site requests.
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
});

const toApiError = async (error: AxiosError): Promise<ApiError> => {
  if (!error.response) return new ApiError('The server could not be reached. Check your connection and try again');
  let body = error.response.data as { error?: { message: string; fields?: Record<string, string> } } | Blob | undefined;
  if (body instanceof Blob) {
    body = await body
      .text()
      .then((text) => JSON.parse(text) as { error?: { message: string } })
      .catch(() => undefined);
  }
  const details = (body as { error?: { message: string; fields?: Record<string, string> } } | undefined)?.error;
  return new ApiError(
    details?.message ?? 'Something went wrong. Please try again',
    error.response.status,
    details?.fields,
  );
};

http.interceptors.response.use(undefined, async (error: AxiosError) => {
  if (axios.isCancel(error)) throw error;
  const apiError = await toApiError(error);
  const url = error.config?.url ?? '';
  if (apiError.status === 401 && url !== '/auth/login' && url !== '/auth/me') {
    window.dispatchEvent(new Event(SESSION_ENDED));
  }
  throw apiError;
});

type Payload = object | FormData | undefined;
const unwrap = <T>(promise: Promise<{ data: { data: T } }>) => promise.then((res) => res.data?.data);

export const api = {
  get: <T>(url: string, params?: object) => unwrap<T>(http.get(url, { params })),
  post: <T = void>(url: string, body?: Payload) => unwrap<T>(http.post(url, body ?? {})),
  put: <T = void>(url: string, body?: Payload) => unwrap<T>(http.put(url, body)),
  patch: <T = void>(url: string, body?: Payload) => unwrap<T>(http.patch(url, body)),
  delete: (url: string) => http.delete(url).then(() => undefined),
};

/** Fetches a file with the session cookie and hands it to the browser as a download. */
export const download = async (url: string, fallbackName: string, params?: object) => {
  const res = await http.get<Blob>(url, { params, responseType: 'blob' });
  const header = String(res.headers['content-disposition'] ?? '');
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  const plain = /filename="?([^";]+)"?/i.exec(header)?.[1];
  const href = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = href;
  link.download = encoded ? decodeURIComponent(encoded) : (plain ?? fallbackName);
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
};

export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again';

import type { VercelRequest, VercelResponse } from '@vercel/node';

interface ReqOptions {
  method?: string;
  body?: unknown;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  ip?: string;
}

export function mockReq(options: ReqOptions = {}): VercelRequest {
  const { method = 'GET', body, query = {}, headers = {}, ip = '127.0.0.1' } = options;
  return {
    method,
    body,
    query,
    headers,
    socket: { remoteAddress: ip },
  } as unknown as VercelRequest;
}

export interface MockRes {
  statusCode: number;
  headers: Record<string, string | string[]>;
  body: any;
  setHeader: (key: string, value: string | string[]) => MockRes;
  getHeader: (key: string) => string | string[] | undefined;
  end: (chunk?: string) => MockRes;
}

export function mockRes(): VercelResponse & MockRes {
  const res: MockRes = {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(key, value) {
      res.headers[key.toLowerCase()] = value;
      return res;
    },
    getHeader(key) {
      return res.headers[key.toLowerCase()];
    },
    end(chunk) {
      if (chunk) {
        try {
          res.body = JSON.parse(chunk);
        } catch {
          res.body = chunk;
        }
      }
      return res;
    },
  };
  return res as unknown as VercelResponse & MockRes;
}

export function jsonResponse(data: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as Response;
}

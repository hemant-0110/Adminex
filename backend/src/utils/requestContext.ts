import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestContextSnapshot {
  requestId: string | null;
  ipAddress: string;
  userAgent: string;
}

const requestContextStorage = new AsyncLocalStorage<RequestContextSnapshot>();

export function runWithRequestContext(
  context: RequestContextSnapshot,
  fn: () => void
): void {
  requestContextStorage.run(context, fn);
}

export function getRequestContext(): RequestContextSnapshot {
  return (
    requestContextStorage.getStore() ?? {
      requestId: null,
      ipAddress: "system",
      userAgent: "system",
    }
  );
}

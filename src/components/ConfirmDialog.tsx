import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

interface Pending {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);

  const confirm = useCallback<ConfirmFn>((input) => {
    const options: ConfirmOptions = typeof input === 'string' ? { message: input } : input;
    return new Promise<boolean>((resolve) => {
      const p = { options, resolve };
      pendingRef.current = p;
      setPending(p);
    });
  }, []);

  const close = (result: boolean) => {
    pendingRef.current?.resolve(result);
    pendingRef.current = null;
    setPending(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <div className="mg-modal-backdrop" role="dialog" aria-modal="true" onClick={() => close(false)}>
          <div className="mg-modal" onClick={(e) => e.stopPropagation()}>
            <div className="p-4">
              <h5 className="mb-2">{pending.options.title || 'Please confirm'}</h5>
              <p className="text-muted mb-4" style={{ whiteSpace: 'pre-line' }}>
                {pending.options.message}
              </p>
              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="btn btn-outline-secondary" onClick={() => close(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`btn ${pending.options.danger === false ? 'btn-mg-primary' : 'btn-danger'}`}
                  onClick={() => close(true)}
                >
                  {pending.options.confirmLabel || 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
}

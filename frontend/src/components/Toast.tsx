import { AlertCircle, CheckCircle2 } from 'lucide-react';

export interface ToastState {
  message: string;
  kind: 'info' | 'error';
}

export function Toast({ toast }: { toast: ToastState | null }) {
  if (!toast) return null;
  return (
    <div className={`toast ${toast.kind}`} role="status">
      {toast.kind === 'error' ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
      <span>{toast.message}</span>
    </div>
  );
}

import React from 'react';
import { Check } from 'lucide-react';
import type { ToastState } from '../../hooks/useToast';

interface ToastBannerProps {
  toast: ToastState | null;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toast }) => {
  if (!toast) return null;

  return (
    <div
      className={`toast-banner ${
        toast.tone === 'error' ? 'is-error' : toast.tone === 'success' ? 'is-success' : ''
      }`}
      role="status"
      aria-live="polite"
    >
      {toast.tone === 'success' && <Check size={16} />}
      <span>{toast.message}</span>
    </div>
  );
};

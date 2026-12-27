import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useAnimatedVisibility } from '../../hooks/useAnimatedVisibility';
import type { ToastState } from '../../hooks/useToast';

interface ToastBannerProps {
  toast: ToastState | null;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toast }) => {
  const [renderedToast, setRenderedToast] = useState<ToastState | null>(toast);
  const { shouldRender, isClosing } = useAnimatedVisibility(Boolean(toast), 170);

  useEffect(() => {
    if (toast) setRenderedToast(toast);
  }, [toast]);

  if (!shouldRender || !renderedToast) return null;

  return (
    <div
      className={`toast-banner ${
        renderedToast.tone === 'error'
          ? 'is-error'
          : renderedToast.tone === 'success'
            ? 'is-success'
            : ''
      } ${isClosing ? 'is-closing' : ''}`}
      role="status"
      aria-live="polite"
    >
      {renderedToast.tone === 'success' && <Check size={16} />}
      <span>{renderedToast.message}</span>
    </div>
  );
};

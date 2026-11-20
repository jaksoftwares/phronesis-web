'use client';

import { Toaster as Sonner, toast as sonnerToast } from 'sonner';

/**
 * Toasts confirm that something happened ("Payment proof uploaded"). They are announced politely and
 * never carry the only copy of important information or an action that can't be found elsewhere.
 * No alert() anywhere in the product.
 */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      closeButton
      duration={5000}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-[min(28rem,calc(100vw-2rem))] items-start gap-3 rounded-md border border-line bg-paper px-4 py-3 text-body-s text-ink shadow-overlay',
          title: 'font-semibold text-ink',
          description: 'text-ink-2',
          success: '[&_[data-icon]]:text-success',
          error: '[&_[data-icon]]:text-danger',
          warning: '[&_[data-icon]]:text-warning',
          info: '[&_[data-icon]]:text-info',
          closeButton: 'text-ink-3 hover:text-ink',
          actionButton: 'rounded-sm px-2 py-1 font-semibold text-crimson hover:bg-crimson-soft',
        },
      }}
    />
  );
}

export const toast = {
  success: (title: string, description?: string) => sonnerToast.success(title, { description }),
  error: (title: string, description?: string) => sonnerToast.error(title, { description }),
  info: (title: string, description?: string) => sonnerToast.info(title, { description }),
  warning: (title: string, description?: string) => sonnerToast.warning(title, { description }),
};

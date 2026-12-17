import { useEffect, useRef } from 'react';

/**
 * For a dialog that loads only when first opened, and so has no trigger of its own: gives the keyboard
 * focus back to the button that opened it. Put the returned ref on that button.
 */
export function useReturnedFocus(open: boolean) {
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    // After the dialog has let go of the focus.
    if (wasOpen.current && !open) setTimeout(() => button.current?.focus(), 0);
    wasOpen.current = open;
  }, [open]);
  return button;
}

import { useLayoutEffect } from "react";

// A native window can be closed without blurring the active field first.
// Register protection in the same commit as the edit, before the next paint.
export function useCloseGuard(dirty: boolean) {
  useLayoutEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty]);
}

// Dialog edits are not part of the deck until Apply. Never let a save
// shortcut silently write the old deck or a window close discard a draft.
export function useDraftGuard(dirty: boolean, requestClose: () => void, explainSave: () => void) {
  useCloseGuard(dirty);
  useLayoutEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" || event.key === "F12") {
        event.preventDefault();
        event.stopPropagation();
        explainSave();
      }
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("studio-request-close", requestClose);
    window.addEventListener("studio-draft-save", explainSave);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("studio-request-close", requestClose);
      window.removeEventListener("studio-draft-save", explainSave);
    };
  });
}

import { useLayoutEffect } from "react";

// Dialog edits are not part of the deck until Apply. Never let a save
// shortcut silently write the old deck or a window close discard a draft.
export function useDraftGuard(dirty: boolean, requestClose: () => void, explainSave: () => void) {
  useLayoutEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" || event.key === "F12") {
        event.preventDefault();
        event.stopPropagation();
        explainSave();
      }
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener("keydown", key, true);
    window.addEventListener("studio-request-close", requestClose);
    window.addEventListener("studio-draft-save", explainSave);
    return () => {
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("studio-request-close", requestClose);
      window.removeEventListener("studio-draft-save", explainSave);
    };
  });
}

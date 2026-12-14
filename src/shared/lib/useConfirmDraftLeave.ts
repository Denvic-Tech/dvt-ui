import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// BrowserRouter does not provide the data router's useBlocker. Guard links
// (including those in the app bar), browser traversal and document unload.
export function useConfirmDraftLeave(
  dirty: boolean,
  message: string,
  scope?: string
) {
  const { pathname, key } = useLocation();

  useEffect(() => {
    if (!dirty) return;

    const staysOnPage = (path: string) =>
      scope
        ? path === scope || path.startsWith(scope + '/')
        : path === pathname;
    const confirmLeave = () => window.confirm(message);
    const entry = window.history.state;
    const url = window.location.href;
    const onPopState = (event: PopStateEvent) => {
      if (staysOnPage(window.location.pathname) || confirmLeave()) return;
      // Restore the prior entry before BrowserRouter unmounts the grid.
      event.stopImmediatePropagation();
      const delta = entry?.idx - event.state?.idx;
      if (Number.isInteger(delta) && delta !== 0) {
        window.history.go(delta);
      } else {
        // An entry created outside BrowserRouter may have no history index.
        window.history.pushState(entry, '', url);
      }
    };
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (
        !link ||
        (link.target && link.target !== '_self') ||
        link.hasAttribute('download') ||
        link.origin !== window.location.origin ||
        staysOnPage(link.pathname)
      )
        return;
      if (!confirmLeave()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('popstate', onPopState, true);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('popstate', onPopState, true);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, pathname, key, scope, message]);
}

import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";

import type { PDFInstance } from "../pdf.js";
import type { DocumentProps } from "../types/props.type.js";

export interface UsePDFInstance {
  loading: boolean;
  blob: Blob | null;
  url: string | null;
  error: any;
}

/**
 * Renders a document to a Blob and an object URL, again on every `update`. One render runs at a
 * time; an update during a render waits, and a newer one replaces it. Old URLs are revoked.
 */
export function usePDF({ document }: { document?: ReactElement<DocumentProps> } = {}): [
  UsePDFInstance,
  (newDocument: ReactElement<DocumentProps>) => void,
] {
  const [state, setState] = useState<UsePDFInstance>({
    url: null,
    blob: null,
    error: null,
    loading: !!document,
  });
  const instance = useRef<((document: ReactElement<DocumentProps>) => void) | null>(null);

  useEffect(() => {
    // The renderer loads on the first document, so a component that renders in a worker, and never
    // gets one, keeps it out of the page's bundle.
    let current: PDFInstance | undefined;
    let next: ReactElement<DocumentProps> | undefined;
    let loading: Promise<void> | undefined;
    let running = false;
    let queued = false;
    let unmounted = false;
    let url: string | null = null;

    const render = async () => {
      if (running) {
        queued = true;
        return;
      }
      running = true;
      setState((prev) => ({ ...prev, loading: true }));
      try {
        const blob = await current!.toBlob();
        if (!unmounted) {
          if (url) URL.revokeObjectURL(url);
          url = URL.createObjectURL(blob);
          setState({ blob, url, error: null, loading: false });
        }
      } catch (error) {
        // After unmount the cleanup has emptied the container, so this render can only fail. Under
        // StrictMode that happens on every mount in development; it isn't the app's error.
        if (!unmounted) {
          console.error(error);
          setState((prev) => ({ ...prev, error, loading: false }));
        }
      }
      running = false;
      if (queued && !unmounted) {
        queued = false;
        render();
      }
    };

    instance.current = (newDocument) => {
      if (current) return current.updateContainer(newDocument);
      next = newDocument;
      loading ??= import("../pdf.js").then(
        ({ pdf }) => {
          if (unmounted) return;
          current = pdf();
          current.on("change", render);
          current.updateContainer(next!);
        },
        (error) => {
          if (!unmounted) setState((prev) => ({ ...prev, error, loading: false }));
        },
      );
    };
    if (document) instance.current(document);
    return () => {
      unmounted = true;
      current?.removeListener("change", render);
      current?.updateContainer(null as unknown as ReactElement);
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `document` is only the first value.
  }, []);

  const update = useCallback(
    (newDocument: ReactElement<DocumentProps>) => instance.current?.(newDocument),
    [],
  );
  return [state, update];
}

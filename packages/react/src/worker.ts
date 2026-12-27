import { createElement, useEffect, useRef, useState, type ReactElement } from "react";

import { loadPageWidth } from "#engine";

import type { UsePDFInstance } from "./dom/use-pdf.js";
import { pdf } from "./pdf.js";
import type { DocumentProps } from "./types/props.type.js";

type Request<P> = { id: number; props: P };
type Response = { id: number; blob?: Blob; error?: unknown };

/** A worker made by `createPDFWorker`. */
export interface PDFWorker<P = unknown> {
  /** Renders `props` in the worker, starting it first if this is the first render. */
  render(props: P): Promise<Blob>;
}

/**
 * Call inside a Worker: renders the `document` component with the props of every
 * `renderInWorker` call from the page, React and engine included. Props must survive
 * `postMessage` (no functions).
 */
export function expose<P extends object>(document: (props: P) => ReactElement<DocumentProps>) {
  // Loads the engine now, so the first render doesn't wait for it. A failed load fails that
  // render, which reports it.
  loadPageWidth().catch(() => {});
  addEventListener("message", async (event) => {
    const { id, props } = (event as MessageEvent<Request<P>>).data;
    try {
      const element = createElement(document, props) as ReactElement<DocumentProps>;
      const blob = await pdf(element).toBlob();
      postMessage({ id, blob } satisfies Response);
    } catch (error) {
      postMessage({ id, error } satisfies Response);
    }
  });
}

let nextId = 0;

/** Asks a Worker that called `expose` to render with `props`, and resolves with the PDF. */
export function renderInWorker<P>(worker: Worker, props: P): Promise<Blob> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const onMessage = ({ data }: MessageEvent<Response>) => {
      if (data.id !== id) return;
      worker.removeEventListener("message", onMessage);
      if (data.blob) resolve(data.blob);
      else reject(data.error);
    };
    worker.addEventListener("message", onMessage);
    try {
      worker.postMessage({ id, props } satisfies Request<P>);
    } catch (error) {
      worker.removeEventListener("message", onMessage);
      const reason = error instanceof Error ? error.message : String(error);
      reject(
        new Error(
          `The worker's props can't be sent to it: ${reason}. Pass plain data (no functions, React elements or class instances).`,
          { cause: error },
        ),
      );
    }
  });
}

/**
 * Gives a worker that `create` starts on the first render, then shares across every render and
 * component. Call it once, outside components; it never starts on the server.
 */
export function createPDFWorker<P = unknown>(create: () => Worker): PDFWorker<P> {
  // ponytail: the worker lives as long as the page; add a `terminate` when an app needs to free it.
  let worker: Worker | undefined;
  return { render: (props) => renderInWorker((worker ??= create()), props) };
}

/**
 * Renders `props` in `worker` (one that called `expose`, or a `createPDFWorker`) and again
 * whenever `props` change. Gives the same `{ loading, blob, url, error }` as `usePDF`. A result
 * for older props is dropped, and old object URLs are revoked. With no `worker` yet, it waits.
 */
export function usePDFWorker<P>(
  worker: Worker | PDFWorker<P> | null | undefined,
  props: P,
): UsePDFInstance {
  const [state, setState] = useState<UsePDFInstance>({
    url: null,
    blob: null,
    error: null,
    loading: !!worker,
  });
  const url = useRef<string | null>(null);
  // ponytail: props are compared by their JSON, so values JSON can't tell apart (a Date and its
  // ISO string, a Map) don't trigger a render. They must survive `postMessage` anyway.
  const key = JSON.stringify(props);

  useEffect(() => {
    if (!worker) return;
    let stale = false;
    setState((prev) => ({ ...prev, loading: true }));
    ("render" in worker ? worker.render(props) : renderInWorker(worker, props)).then(
      (blob) => {
        if (stale) return;
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = URL.createObjectURL(blob);
        setState({ blob, url: url.current, error: null, loading: false });
      },
      (error) => {
        if (!stale) setState((prev) => ({ ...prev, error, loading: false }));
      },
    );
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `props`.
  }, [worker, key]);

  useEffect(
    () => () => {
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );
  return state;
}

/** Creates a Worker once, on mount, and terminates it on unmount. It is `null` until then. */
export function useWorker(create: () => Worker): Worker | null {
  const [worker, setWorker] = useState<Worker | null>(null);
  useEffect(() => {
    const created = create();
    setWorker(created);
    return () => created.terminate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- created once.
  }, []);
  return worker;
}

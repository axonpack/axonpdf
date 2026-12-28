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
  // The script has started: log later uncaught errors here and keep them from the page, which
  // takes any error event for a failed start.
  addEventListener("error", (event) => {
    event.preventDefault();
    console.error((event as ErrorEvent).error ?? (event as ErrorEvent).message);
  });
  addEventListener("message", async (event) => {
    const { id, props } = (event as MessageEvent<Request<P>>).data;
    try {
      const element = createElement(document, props) as ReactElement<DocumentProps>;
      const blob = await pdf(element).toBlob();
      postMessage({ id, blob } satisfies Response);
    } catch (error) {
      try {
        postMessage({ id, error } satisfies Response);
      } catch {
        // An error that can't be cloned would leave the page waiting forever: send its text.
        postMessage({ id, error: new Error(String(error)) } satisfies Response);
      }
    }
  });
}

let nextId = 0;

interface Watched {
  /** Set by an error event: the script didn't load or threw before it called `expose`. */
  failed?: Error;
}
const watched = new WeakMap<Worker, Watched>();

function watch(worker: Worker): Watched {
  let state = watched.get(worker);
  if (state) return state;
  const created: Watched = {};
  worker.addEventListener("error", (event) => {
    const reason = (event as ErrorEvent).message || "its script didn't load";
    created.failed ??= new Error(`The PDF worker failed: ${reason}`);
  });
  watched.set(worker, (state = created));
  return state;
}

/**
 * Asks a Worker that called `expose` to render with `props`, and resolves with the PDF. Rejects if
 * the worker failed to start (its script didn't load or threw as it started), now or before, or if
 * its answer can't be read. An error the worker throws after it started doesn't stop the render.
 */
export function renderInWorker<P>(worker: Worker, props: P): Promise<Blob> {
  const id = nextId++;
  const state = watch(worker);
  if (state.failed) return Promise.reject(state.failed);
  return new Promise((resolve, reject) => {
    const stop = () => {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      worker.removeEventListener("messageerror", onMessageError);
    };
    const onMessage = ({ data }: MessageEvent<Response>) => {
      if (data.id !== id) return;
      stop();
      if (data.blob) resolve(data.blob);
      else reject(data.error);
    };
    const onError = () => {
      if (!state.failed) return;
      stop();
      reject(state.failed);
    };
    const onMessageError = () => {
      stop();
      reject(new Error("The PDF worker's answer couldn't be read"));
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.addEventListener("messageerror", onMessageError);
    try {
      worker.postMessage({ id, props } satisfies Request<P>);
    } catch (error) {
      stop();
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
 * component. Call it once, outside components; it never starts on the server. A worker that failed
 * to start is ended, and the next render starts a new one.
 */
export function createPDFWorker<P = unknown>(create: () => Worker): PDFWorker<P> {
  // ponytail: the worker lives as long as the page; add a `terminate` when an app needs to free it.
  let worker: Worker | undefined;
  return {
    render: (props) => {
      if (worker && watch(worker).failed) {
        worker.terminate();
        worker = undefined;
      }
      return renderInWorker((worker ??= create()), props);
    },
  };
}

/**
 * Renders `props` in `worker` (one that called `expose`, or a `createPDFWorker`) and again
 * whenever `props` change. Gives the same `{ loading, blob, url, error }` as `usePDF`. One render
 * runs at a time: props that change during it wait, and only the newest are rendered next. Old
 * object URLs are revoked. With no `worker` yet, it waits.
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
  /** What to render next; a new object for every change, unset after unmount. */
  const latest = useRef<{ worker: Worker | PDFWorker<P>; props: P } | undefined>(undefined);
  const running = useRef(false);
  // ponytail: props are compared by their JSON, so values JSON can't tell apart (a Date and its
  // ISO string, a Map) don't trigger a render. They must survive `postMessage` anyway.
  const key = JSON.stringify(props);

  useEffect(() => {
    latest.current = worker ? { worker, props } : undefined;
    if (!worker) {
      // A render still running for the old worker is dropped when it ends.
      setState((prev) => (prev.loading ? { ...prev, loading: false } : prev));
      return;
    }
    setState((prev) => (prev.loading ? prev : { ...prev, loading: true }));
    if (running.current) return;
    running.current = true;
    (async () => {
      for (let sent = latest.current; sent; sent = latest.current) {
        const { worker, props } = sent;
        let blob: Blob | undefined;
        let error: unknown;
        try {
          blob = await ("render" in worker ? worker.render(props) : renderInWorker(worker, props));
        } catch (caught) {
          error = caught;
        }
        // Newer props came in while this rendered: render those, drop this.
        if (latest.current !== sent) continue;
        running.current = false;
        if (!blob) return setState((prev) => ({ ...prev, error, loading: false }));
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = URL.createObjectURL(blob);
        return setState({ blob, url: url.current, error: null, loading: false });
      }
      running.current = false;
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `props`.
  }, [worker, key]);

  useEffect(
    () => () => {
      latest.current = undefined;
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
    // Listens from the start, so an error while the script loads isn't missed before the first render.
    watch(created);
    setWorker(created);
    return () => created.terminate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- created once.
  }, []);
  return worker;
}

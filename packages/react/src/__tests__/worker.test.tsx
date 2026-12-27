import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  BlobProvider,
  Document,
  PDFDownloadLink,
  PDFViewer,
  Page,
  Text,
  createRenderer,
} from "../index.browser.js";
import type { Container } from "../types/instance.type.js";
import {
  createPDFWorker,
  expose,
  renderInWorker,
  usePDFWorker,
  useWorker,
  type PDFWorker,
} from "../worker.js";
import type { UsePDFInstance } from "../dom/use-pdf.js";

type Props = { label: string; fail?: boolean; delay?: number };

function Labelled({ label, fail }: Props) {
  if (fail) throw new Error("bad props");
  return (
    <Document>
      <Page>
        <Text>{label}</Text>
      </Page>
    </Document>
  );
}

/**
 * A Worker that runs `expose`'s handler in this thread. `delay` holds a request back, so a test
 * can make an older render finish after a newer one. `sent` lists the props of every request.
 * `throwInside` fires an uncaught error in the worker, which reaches the page unless it's cancelled.
 */
function fakeWorker(document: typeof Labelled = Labelled) {
  const sent: Props[] = [];
  const inside = new EventTarget();
  const outside = new EventTarget();
  vi.stubGlobal("addEventListener", inside.addEventListener.bind(inside));
  vi.stubGlobal("postMessage", (data: unknown) =>
    outside.dispatchEvent(new MessageEvent("message", { data })),
  );
  expose(document);
  inside.addEventListener("error", (event) => {
    if (!event.defaultPrevented)
      outside.dispatchEvent(Object.assign(new Event("error"), { message: "Uncaught Error" }));
  });
  return Object.assign(outside, {
    sent,
    terminate: vi.fn(),
    throwInside: (error: Error) =>
      inside.dispatchEvent(Object.assign(new Event("error", { cancelable: true }), { error })),
    postMessage: (data: { props: Props }) => {
      sent.push(data.props);
      setTimeout(
        () => inside.dispatchEvent(new MessageEvent("message", { data })),
        data.props.delay ?? 0,
      );
    },
  }) as unknown as Worker & {
    sent: Props[];
    terminate: ReturnType<typeof vi.fn>;
    throwInside: (error: Error) => void;
  };
}

function mountHost(element: React.ReactElement) {
  const container: Container = { document: null };
  const renderer = createRenderer({ onChange: () => {} });
  const root = renderer.createContainer(container, (e) => {
    throw e;
  });
  renderer.updateContainer(element, root, null);
  return {
    get node() {
      return container.document!;
    },
    update: (next: React.ReactElement | null) => renderer.updateContainer(next, root, null),
  };
}

const text = async (blob: Blob | null) =>
  new TextDecoder("latin1").decode(await blob!.arrayBuffer());

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("usePDFWorker", () => {
  const states: UsePDFInstance[] = [];
  function Probe({ worker, props }: { worker: Worker | PDFWorker<Props>; props: Props }) {
    states.push(usePDFWorker(worker, props));
    return null;
  }
  afterEach(() => {
    states.length = 0;
  });

  it("is loading, then gives a URL and the PDF blob", async () => {
    mountHost(<Probe worker={fakeWorker()} props={{ label: "One" }} />);
    expect(states[0]).toMatchObject({ loading: true, url: null, blob: null, error: null });
    await vi.waitFor(() => expect(states.at(-1)!.url).toMatch(/^blob:/));
    expect(states.at(-1)!.loading).toBe(false);
    expect(await text(states.at(-1)!.blob)).toMatch(/^%PDF-/);
  });

  it("gives the error the worker sent back", async () => {
    mountHost(<Probe worker={fakeWorker()} props={{ label: "x", fail: true }} />);
    await vi.waitFor(() => expect(states.at(-1)!.error).toBeInstanceOf(Error));
    expect(states.at(-1)).toMatchObject({ loading: false, url: null });
  });

  it("renders again when props change, and drops a result for older props", async () => {
    const worker = fakeWorker();
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const host = mountHost(<Probe worker={worker} props={{ label: "First" }} />);
    await vi.waitFor(() => expect(states.at(-1)!.url).toMatch(/^blob:/));
    const first = states.at(-1)!.url!;

    host.update(<Probe worker={worker} props={{ label: "Slow", delay: 50 }} />);
    host.update(<Probe worker={worker} props={{ label: "Fast" }} />);
    await vi.waitFor(() => expect(states.at(-1)!.url).not.toBe(first));
    expect(revoke).toHaveBeenCalledWith(first);
    const fast = states.at(-1)!;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(states.at(-1)!.url).toBe(fast.url);
  });

  it("renders only the newest props once the running render ends", async () => {
    const worker = fakeWorker();
    const host = mountHost(<Probe worker={worker} props={{ label: "Slow", delay: 50 }} />);
    host.update(<Probe worker={worker} props={{ label: "Skipped" }} />);
    host.update(<Probe worker={worker} props={{ label: "Newest" }} />);
    await vi.waitFor(() => expect(states.at(-1)!.url).toMatch(/^blob:/));
    expect(worker.sent.map((p) => p.label)).toEqual(["Slow", "Newest"]);
  });

  it("stops loading when the worker goes away during a render, and drops that render", async () => {
    const worker = fakeWorker();
    const host = mountHost(<Probe worker={worker} props={{ label: "Slow", delay: 30 }} />);
    host.update(<Probe worker={null as unknown as Worker} props={{ label: "Slow", delay: 30 }} />);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(states.at(-1)).toMatchObject({ loading: false, url: null });
  });

  it("does nothing after an unmount during a render", async () => {
    const create = vi.spyOn(URL, "createObjectURL");
    const host = mountHost(<Probe worker={fakeWorker()} props={{ label: "Slow", delay: 30 }} />);
    host.update(null);
    const count = states.length;
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(states).toHaveLength(count);
    expect(create).not.toHaveBeenCalled();
  });

  it("clears the error once a later render succeeds", async () => {
    const worker = fakeWorker();
    const host = mountHost(<Probe worker={worker} props={{ label: "x", fail: true }} />);
    await vi.waitFor(() => expect(states.at(-1)!.error).toBeInstanceOf(Error));
    host.update(<Probe worker={worker} props={{ label: "y" }} />);
    await vi.waitFor(() => expect(states.at(-1)!.url).toMatch(/^blob:/));
    expect(states.at(-1)!.error).toBeNull();
  });

  it("takes a createPDFWorker, which starts its worker once, on the first render", async () => {
    const worker = fakeWorker();
    const create = vi.fn(() => worker);
    const shared = createPDFWorker<Props>(create);
    expect(create).not.toHaveBeenCalled();
    mountHost(<Probe worker={shared} props={{ label: "One" }} />);
    mountHost(<Probe worker={shared} props={{ label: "Two" }} />);
    await vi.waitFor(() => expect(states.filter((s) => s.url).length).toBe(2));
    expect(create).toHaveBeenCalledTimes(1);
    expect(worker.sent).toHaveLength(2);
  });
});

describe("expose", () => {
  it("renders the component itself, hooks included", async () => {
    function WithState({ label }: Props) {
      const [text] = useState(`state ${label}`);
      return <Labelled label={text} />;
    }
    const blob = await renderInWorker(fakeWorker(WithState), { label: "x" });
    expect(await text(blob)).toMatch(/^%PDF-/);
  });

  it("sends the error's text when the error itself can't be sent", async () => {
    const worker = fakeWorker();
    const answer = globalThis.postMessage;
    vi.stubGlobal("postMessage", (data: { error?: unknown }) => {
      if (
        data.error &&
        !(data.error instanceof Error && data.error.message === "Error: bad props")
      ) {
        throw new DOMException("could not be cloned", "DataCloneError");
      }
      answer(data, "*");
    });
    await expect(renderInWorker(worker, { label: "x", fail: true })).rejects.toThrow(
      "Error: bad props",
    );
  });
});

describe("renderInWorker", () => {
  it("rejects with a clear error when the props can't be sent", async () => {
    const worker = fakeWorker();
    worker.postMessage = () => {
      throw new DOMException("() => {} could not be cloned.", "DataCloneError");
    };
    const remove = vi.spyOn(worker, "removeEventListener");
    await expect(renderInWorker(worker, { label: "x" })).rejects.toThrow(
      "The worker's props can't be sent to it: () => {} could not be cloned.",
    );
    expect(remove).toHaveBeenCalled();
  });
});

describe("a worker that fails", () => {
  const failToStart = (worker: Worker, message?: string) =>
    worker.dispatchEvent(Object.assign(new Event("error"), { message }));

  it("rejects its render, and every render after, with the worker's error", async () => {
    const worker = fakeWorker();
    worker.postMessage = () => {};
    const rendering = renderInWorker(worker, { label: "x" });
    failToStart(worker, "Uncaught ReferenceError: window is not defined");
    const error = "The PDF worker failed: Uncaught ReferenceError: window is not defined";
    await expect(rendering).rejects.toThrow(error);
    await expect(renderInWorker(worker, { label: "y" })).rejects.toThrow(error);
  });

  it("keeps rendering after an error thrown once it started, and logs it in the worker", async () => {
    const worker = fakeWorker();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await renderInWorker(worker, { label: "x" });
    const error = new Error("a timer in the worker threw");
    worker.throwInside(error);
    expect(log).toHaveBeenCalledWith(error);
    expect(await text(await renderInWorker(worker, { label: "y" }))).toMatch(/^%PDF-/);
  });

  it("keeps its first render after an error thrown during it, though it was watched late", async () => {
    // Like `useWorker` or a plain Worker: the page starts listening only at the first render.
    const worker = fakeWorker();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rendering = renderInWorker(worker, { label: "x" });
    worker.throwInside(new Error("thrown during the first render"));
    expect(await text(await rendering)).toMatch(/^%PDF-/);
    expect(await text(await renderInWorker(worker, { label: "y" }))).toMatch(/^%PDF-/);
  });

  it("rejects when its answer can't be read", async () => {
    const worker = fakeWorker();
    worker.postMessage = () => {};
    const rendering = renderInWorker(worker, { label: "x" });
    worker.dispatchEvent(new Event("messageerror"));
    await expect(rendering).rejects.toThrow("The PDF worker's answer couldn't be read");
  });

  it("is ended by createPDFWorker if it failed to start, and the next render starts a new one", async () => {
    const broken = fakeWorker();
    broken.postMessage = () => {};
    const create = vi.fn<() => Worker>().mockReturnValueOnce(broken).mockImplementation(fakeWorker);
    const shared = createPDFWorker<Props>(create);
    const first = shared.render({ label: "x" });
    failToStart(broken);
    await expect(first).rejects.toThrow("The PDF worker failed: its script didn't load");
    expect(await text(await shared.render({ label: "y" }))).toMatch(/^%PDF-/);
    expect(broken.terminate).toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("is kept by createPDFWorker after an error thrown once it started", async () => {
    const worker = fakeWorker();
    const create = vi.fn(() => worker);
    const shared = createPDFWorker<Props>(create);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await shared.render({ label: "x" });
    worker.throwInside(new Error("a timer in the worker threw"));
    await shared.render({ label: "y" });
    expect(worker.terminate).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe("useWorker", () => {
  it("creates the worker once and terminates it on unmount, revoking the URL", async () => {
    const worker = fakeWorker();
    const create = vi.fn(() => worker);
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    let state!: UsePDFInstance;
    function App() {
      state = usePDFWorker(useWorker(create), { label: "Mine" });
      return null;
    }
    const host = mountHost(<App />);
    await vi.waitFor(() => expect(state.url).toMatch(/^blob:/));
    expect(create).toHaveBeenCalledTimes(1);
    host.update(null);
    expect(worker.terminate).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith(state.url);
  });

  it("rejects the first render of a worker that failed to load before it", async () => {
    const broken = fakeWorker();
    broken.postMessage = () => {};
    let state!: UsePDFInstance;
    function App() {
      state = usePDFWorker(
        useWorker(() => {
          // The script fails after the worker is made, before the first render reaches it.
          queueMicrotask(() => broken.dispatchEvent(new Event("error")));
          return broken;
        }),
        { label: "x" },
      );
      return null;
    }
    mountHost(<App />);
    await vi.waitFor(() =>
      expect(state.error?.message).toBe("The PDF worker failed: its script didn't load"),
    );
  });
});

describe("the worker prop", () => {
  it("PDFViewer shows the file the worker rendered", async () => {
    const host = mountHost(<PDFViewer worker={fakeWorker()} props={{ label: "Viewer" }} />);
    await vi.waitFor(() => expect(host.node.props.src).toMatch(/^blob:.*#toolbar=1$/));
  });

  it("PDFDownloadLink links to the file the worker rendered", async () => {
    const host = mountHost(
      <PDFDownloadLink worker={fakeWorker()} props={{ label: "Link" }} fileName="r.pdf" />,
    );
    await vi.waitFor(() => expect(host.node.props.href).toMatch(/^blob:/));
    expect(host.node.props.download).toBe("r.pdf");
  });

  it("BlobProvider gives the blob the worker rendered", async () => {
    let blob: Blob | null = null;
    mountHost(
      <BlobProvider worker={fakeWorker()} props={{ label: "Blob" }}>
        {(params) => {
          blob = params.blob;
          return null;
        }}
      </BlobProvider>,
    );
    await vi.waitFor(() => expect(blob).not.toBeNull());
    expect(await text(blob)).toMatch(/^%PDF-/);
  });
});

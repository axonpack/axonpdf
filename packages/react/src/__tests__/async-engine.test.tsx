import type { Engine } from "@axonpdf/core";
import { describe, expect, it, vi } from "vitest";

import { Rows } from "../extras.js";
import { renderToBuffer } from "../index.node.js";
import { Document, Page, Text } from "../primitives.js";

// The React Native engine renders on a thread of its own: its render, begin and pushRows return
// promises. This one runs each of those a tick later and fails if the engine is read or freed
// while one is still running.
let running = 0;
vi.mock("#engine", async () => {
  const core = await vi.importActual<typeof import("@axonpdf/core")>("@axonpdf/core");
  const later = <T,>(run: () => T) => {
    running++;
    return new Promise<T>((resolve) =>
      setTimeout(() => {
        running--;
        resolve(run());
      }),
    );
  };
  const idle = () => expect(running, "an engine call is still running").toBe(0);
  return {
    ...core,
    createEngine: async (): Promise<Engine> => {
      const engine = await core.createEngine();
      return {
        ...engine,
        render: (...args) => later(() => engine.render(...args) as void),
        begin: (...args) => later(() => engine.begin(...args) as number | undefined),
        pushRows: (...args) => later(() => engine.pushRows(...args) as number | undefined),
        pages() {
          idle();
          return engine.pages();
        },
        free() {
          idle();
          engine.free();
        },
      };
    },
  };
});

const pageCount = (bytes: Uint8Array) =>
  Buffer.from(bytes)
    .toString("latin1")
    .match(/\/Type\s*\/Page\b/g)?.length;

describe("an engine that renders off the JS thread", () => {
  it("is waited for, with the render functions it calls back", async () => {
    const bytes = await renderToBuffer(
      <Document>
        <Page>
          <Text>First page</Text>
          <Text break>Second page</Text>
          <Text fixed render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </Page>
      </Document>,
    );
    expect(pageCount(bytes)).toBe(2);
  });

  it("is waited for between async Rows batches", async () => {
    async function* rows() {
      yield* Array.from({ length: 120 }, (_, i) => `Row ${i}`);
    }
    const bytes = await renderToBuffer(
      <Document>
        <Page>
          <Rows rows={rows()} batchSize={40}>
            {(row) => <Text>{row}</Text>}
          </Rows>
        </Page>
      </Document>,
    );
    expect(pageCount(bytes)).toBeGreaterThan(1);
  });
});

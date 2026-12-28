import { pdf, renderToFile } from "@axonpdf/react-native";
import { File, Paths } from "expo-file-system";
import { useEffect, useState } from "react";
import { Button, StyleSheet, Text, View } from "react-native";

import { Report } from "./report";

/**
 * Writes report.pdf to the app's documents folder and says how it went, with the longest time the
 * JS thread couldn't run a timer during the render.
 */
async function writeReport() {
  let last = Date.now();
  let pause = 0;
  const timer = setInterval(() => {
    pause = Math.max(pause, Date.now() - last);
    last = Date.now();
  }, 10);
  try {
    const started = Date.now();
    const path = await renderToFile(<Report />, new File(Paths.document, "report.pdf").uri);
    const ms = Date.now() - started;
    const bytes = await pdf(<Report />).toBuffer();
    return `Wrote ${path} in ${ms} ms. toBuffer gave ${bytes.length} bytes. Longest JS pause: ${pause} ms.`;
  } finally {
    clearInterval(timer);
  }
}

export default function App() {
  const [status, setStatus] = useState("Rendering…");
  const run = () =>
    writeReport().then(setStatus, (error) => setStatus(`Failed: ${error?.message ?? error}`));
  useEffect(() => {
    run();
  }, []);
  // The status is logged too, so a script can read it from the device log.
  useEffect(() => console.log(`axonpdf example: ${status}`), [status]);
  return (
    <View style={styles.container}>
      <Text testID="status">{status}</Text>
      <Button title="Render again" onPress={run} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
});

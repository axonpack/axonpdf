import { Document, Font, Image, Page, StyleSheet, Text, View } from "@axonpdf/react-native";

// Bundled with the app: Metro serves them in development, the app holds them in a release build.
Font.register({ family: "Lato", src: require("./assets/Lato-Regular.ttf") });
const logo = require("./assets/logo.png");

const rows = Array.from({ length: 90 }, (_, i) => ({
  item: `Line item ${i + 1}`,
  amount: (i + 1) * 12.5,
}));

const s = StyleSheet.create({
  page: { padding: 40, paddingBottom: 60, fontSize: 11, fontFamily: "Lato" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logo: { width: 48, height: 48 },
  title: { fontSize: 24 },
  row: { flexDirection: "row", borderBottom: "0.5pt solid #ccc", paddingVertical: 5 },
  item: { flex: 3 },
  amount: { flex: 1, textAlign: "right" },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 40,
    right: 40,
    textAlign: "center",
    fontSize: 9,
    color: "#888",
  },
});

/** A report long enough for several pages, with the page number in a footer on each. */
export function Report() {
  return (
    <Document title="axonpdf on React Native">
      <Page size="A4" style={s.page}>
        <View style={s.header} fixed>
          <Text style={s.title}>Report</Text>
          <Image src={logo} style={s.logo} />
        </View>
        {rows.map((row) => (
          <View key={row.item} style={s.row} wrap={false}>
            <Text style={s.item}>{row.item}</Text>
            <Text style={s.amount}>${row.amount.toFixed(2)}</Text>
          </View>
        ))}
        <Text
          style={s.footer}
          fixed
          render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
        />
      </Page>
    </Document>
  );
}

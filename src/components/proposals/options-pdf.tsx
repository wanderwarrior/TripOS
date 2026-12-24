// "Compare your options" for the proposal PDFs (all designs). Selling prices
// only, from the customer-safe snapshot.

import { Text, View } from "@react-pdf/renderer";
import type { PdfOptions } from "@/server/services/proposal-pdf";

function rs(n: number) {
  return "Rs. " + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));
}
function clean(t: string | null | undefined) {
  return (t ?? "").replace(/₹\s?/g, "Rs. ").replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, "").trim();
}

export function OptionsPdf({
  options,
  ink,
  muted,
  accent,
  paper,
  line,
  bold,
  display,
}: {
  options: PdfOptions;
  ink: string;
  muted: string;
  accent: string;
  paper: string;
  line: string;
  bold: string;
  display: string;
}) {
  const n = options.cards.length;
  const labelW = 26;
  const colW = (100 - labelW) / n;
  return (
    <View style={{ marginTop: 6, marginBottom: 14 }} wrap={false}>
      <Text style={{ fontFamily: bold, fontSize: 8, letterSpacing: 2, textTransform: "uppercase", color: accent }}>Your options</Text>
      <Text style={{ fontFamily: display, fontSize: 20, marginTop: 4, color: ink }}>{n} ways to take this trip</Text>
      <Text style={{ fontSize: 8.5, color: muted, marginTop: 3 }}>
        This document shows the {clean(options.selectedName)} option day by day. The table shows what changes between the options.
      </Text>
      <View style={{ flexDirection: "row", marginTop: 12 }}>
        {options.cards.map((o, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              marginRight: i < n - 1 ? 6 : 0,
              padding: 10,
              borderRadius: 8,
              borderWidth: o.selected ? 1.4 : 0.6,
              borderColor: o.selected ? ink : line,
              backgroundColor: paper,
            }}
          >
            {o.badge ? <Text style={{ fontFamily: bold, fontSize: 7, letterSpacing: 1, textTransform: "uppercase", color: accent }}>{o.badge}</Text> : null}
            <Text style={{ fontFamily: display, fontSize: 13, color: ink, marginTop: o.badge ? 2 : 0 }}>{clean(o.name)}</Text>
            {o.total !== null ? (
              <>
                {/* No per-person figure when children travel: their prices differ. */}
                <Text style={{ fontFamily: bold, fontSize: 12, color: ink, marginTop: 5 }}>{rs(o.perPerson ?? o.total)}</Text>
                <Text style={{ fontSize: 7.5, color: muted }}>{o.perPerson !== null ? `per person · ${rs(o.total)} total` : "total"}</Text>
                {o.taxTag ? <Text style={{ fontSize: 7.5, color: muted }}>{o.taxTag}</Text> : null}
              </>
            ) : (
              <Text style={{ fontSize: 8, color: muted, marginTop: 5 }}>Price on request</Text>
            )}
            {o.highlights.slice(0, 4).map((h, j) => (
              <Text key={j} style={{ fontSize: 7.5, color: ink, marginTop: j ? 1.5 : 6 }}>• {clean(h)}</Text>
            ))}
          </View>
        ))}
      </View>
      {options.rows.length ? (
        <View style={{ marginTop: 10, borderTopWidth: 0.6, borderTopColor: line }}>
          {options.rows.map((r, i) => (
            <View key={i} style={{ flexDirection: "row", paddingVertical: 4.5, borderBottomWidth: 0.4, borderBottomColor: line }}>
              <Text style={{ width: `${labelW}%`, fontSize: 7.5, color: muted, paddingRight: 6 }}>{clean(r.label)}</Text>
              {r.values.map((v, j) => (
                <Text key={j} style={{ width: `${colW}%`, fontSize: 7.5, paddingRight: 6, color: ink, fontFamily: r.differs ? bold : undefined }}>
                  {clean(v) || "-"}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

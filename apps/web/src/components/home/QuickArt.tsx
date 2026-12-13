import { useId } from "react";

/** Small original illustrations. Each object has its own enamel, a reflective rim and a contact shadow. */
const enamel: Record<string, string[]> = {
  "merge-pdf": ["#ff9973", "#ff4a38", "#bf1639"],
  "compress-pdf": ["#ffdc69", "#ff990c", "#ce4802"],
  "image-converter": ["#6ad9ff", "#2681ff", "#263aac"],
  "image-compressor": ["#77f4f1", "#04aebd", "#01647d"],
  "photo-studio": ["#67e2d7", "#0a9a9e", "#073e54"],
  "invoice-generator": ["#adc4ff", "#546cd5", "#283278"],
  "passport-photo": ["#477bc0", "#22457d", "#091c3a"],
  "bill-splitter": ["#85f1b0", "#15b687", "#006054"],
};

export const hasQuickArt = (id: string) => Object.hasOwn(enamel, id);

export default function QuickArt({ id }: { id: string }) {
  const key = useId();
  const colors = enamel[id];
  if (!colors) return null;
  const paint = (name: string) => "url(#" + key + name + ")";
  const face = paint("coat"), paper = paint("paper"), gold = paint("gold"), shadow = paint("shadow");
  const edge = colors[2];
  const merge = id === "merge-pdf", convert = id === "image-converter";

  function gradient(name: string, stops: string[]) {
    return (
      <linearGradient id={key + name} x1="0" y1="0" x2=".4" y2="1">
        {stops.map((c, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={c} />)}
      </linearGradient>
    );
  }

  function art() {
    switch (id) {
      case "merge-pdf":
      case "compress-pdf": {
        const page = "M17 13a6 6 0 0 1 6-6h19l12 12v29a6 6 0 0 1-6 6H23a6 6 0 0 1-6-6Z";
        return <>
          <g transform="rotate(-12 28 30)">
            <rect x="9" y="9" width="35" height="45" rx="6" fill={edge} />
            <rect x="9" y="7" width="35" height="45" rx="6" fill={paper} stroke={colors[1]} strokeOpacity=".6" />
            <path d="M15 15h20M15 21h14M15 27h18M15 33h15" stroke={colors[1]} strokeWidth="2.5" />
          </g>
          <g transform={merge ? "rotate(8 35 31)" : "translate(-1 0) rotate(4 35 31)"} filter={shadow}>
            <path d={page} fill={edge} transform="translate(0 2)" />
            <path d={page} fill={face} stroke="white" strokeOpacity=".48" />
            <path d="M42 7v9a5 5 0 0 0 5 5h7v-2Z" fill={edge} opacity=".55" />
            <path d="M42 7v8a4 4 0 0 0 4 4h8Z" fill="#fff" fillOpacity=".87" />
            <path d={merge ? "M26 21v3c0 6 9 5 9 12v7m9-20v1c0 6-9 5-9 12m-6 2 6 6 6-6" : "M34 16v11m-5-5 5 5 5-5M34 47V36m-5 5 5-5 5 5"} fill="none" stroke="white" strokeWidth="3.6" />
            {!merge && <path d="M23 31.5h22" stroke={edge} strokeWidth="2.5" />}
          </g>
        </>;
      }

      case "image-converter":
      case "image-compressor":
        return <>
          {convert && <g transform="rotate(-14 29 28)">
            <rect x="8" y="9" width="42" height="36" rx="7" fill="#1f42a7" />
            <rect x="8" y="7" width="42" height="36" rx="7" fill={face} stroke="#b1e1ff" />
          </g>}
          <g transform={convert ? "rotate(7 34 30)" : "rotate(-9 32 30)"} filter={shadow}>
            <rect x="9" y="13" width="46" height="38" rx="7" fill={edge} />
            <rect x="9" y="11" width="46" height="38" rx="7" fill={paper} stroke="white" />
            <rect x="12" y="14" width="40" height="32" rx="4" fill={face} />
            <circle cx="40" cy="23" r="5.5" fill={convert ? "#ffea9d" : gold} />
            <path d="M12 36l10-11q2-2 4 0l16 21H16q-4 0-4-4Z" fill={paper} />
            <path d="M15 46 31 34q3-2 6 0l4 3 11-9v14q0 4-4 4Z" fill={edge} opacity=".82" />
            <path d="M12 18q0-4 4-4h32q4 0 4 4Q23 18 12 35Z" fill="white" opacity=".13" />
          </g>
          <g filter={shadow}>
            <circle cx="46" cy="46" r="13" fill={edge} />
            <circle cx="46" cy="44.5" r="13" fill={face} stroke="white" strokeWidth="1.6" />
            <path d={convert ? "M39 41.5h13l-3.5-3.5M53 47.5H40l3.5 3.5" : "M39 38l5 5h-5m5 0v-5m9 13-5-5h5m-5 0v5"} fill="none" stroke="#fff" strokeWidth="2.5" />
          </g>
        </>;

      case "photo-studio":
        return <g transform="rotate(-6 32 32)">
          <rect x="10" y="13" width="11" height="8" rx="3" fill={gold} />
          <path d="M19 20l5-9q1-2 4-2h10q3 0 4 2l5 9Z" fill={face} stroke={edge} />
          <rect x="5" y="19" width="54" height="35" rx="9" fill={edge} />
          <rect x="5" y="16" width="54" height="35" rx="8" fill={face} stroke="#bafff5" strokeOpacity=".8" />
          <path d="M5 26h54v16q0 9-9 9H14q-9 0-9-9Z" fill="#003346" opacity=".33" />
          <rect x="10" y="20" width="8" height="3.5" rx="1.5" fill="white" />
          <circle cx="32" cy="35" r="17" fill="#061b36" filter={shadow} />
          <circle cx="32" cy="33" r="16.5" fill={paint("rim")} />
          <circle cx="32" cy="33" r="13" fill="#081633" />
          <circle cx="32" cy="33" r="10" fill={face} />
          <circle cx="32" cy="33" r="7.5" fill="#0b1d46" />
          <path d="M25 32q1-7 9-6" fill="none" stroke="white" strokeWidth="2.3" />
          <circle cx="36" cy="37" r="2" fill="#5df5f2" />
          <path d="M53 7q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9" fill={gold} stroke="#fff9d4" />
        </g>;

      case "invoice-generator":
        return <>
          <g transform="rotate(-8 30 31)">
            <rect x="10" y="9" width="39" height="48" rx="6" fill={edge} />
            <rect x="10" y="7" width="39" height="48" rx="6" fill={face} stroke="#b9cdff" />
            <path d="M14 11h31v40l-4-3-4 3-4-3-4 3-4-3-4 3-4-3-3 3Z" fill={paper} />
            <rect x="21" y="5" width="17" height="8" rx="3" fill={paint("rim")} stroke={edge} />
            <path d="M20 20h10" stroke={edge} strokeWidth="3.5" />
            <path d="M20 27h10m7 0h2M20 33h10m7 0h2M20 40h18" stroke="#6d80a7" strokeWidth="2.4" />
          </g>
          <g filter={shadow}>
            <circle cx="45" cy="45" r="13.5" fill="#b4560c" />
            <circle cx="45" cy="43" r="13.5" fill={gold} stroke="#ffedab" />
            <circle cx="45" cy="43" r="10.5" stroke="#ce7e0a" fill="none" />
            <path d="M49 38.5c-2-1-8-2-8 1.5 0 4 8 2 8 6 0 3.5-6 3-8 1.5M45 36v14" stroke="#8c4408" fill="none" strokeWidth="2.2" />
          </g>
        </>;

      case "passport-photo":
        return <>
          <g transform="rotate(-11 27 30)">
            <rect x="9" y="8" width="37" height="48" rx="5" fill={edge} />
            <rect x="10" y="7" width="35" height="47" rx="4" fill={paper} />
            <rect x="9" y="6" width="36" height="46" rx="5" fill={face} stroke="#6381aa" />
            <path d="M14 8v42" stroke={edge} strokeOpacity=".55" strokeWidth="2" />
            <g stroke={gold} fill="none" strokeWidth="1.6">
              <circle cx="29" cy="27" r="10" />
              <ellipse cx="29" cy="27" rx="4.4" ry="10" />
              <path d="M20 24h18M20 30h18" stroke="#ffd47a" />
              <path d="M23 43h12" stroke="#ffd47a" strokeWidth="3" />
            </g>
          </g>
          <g transform="rotate(10 44 39)" filter={shadow}>
            <rect x="31" y="23" width="26" height="33" rx="3" fill={paper} stroke="white" />
            <rect x="33" y="25" width="22" height="26" rx="2" fill="#a8def6" />
            <path d="M34 51q0-9 10-9t10 9" fill={face} />
            <path d="M41 42v2l3 4 3-4v-4Z" fill="#e7915f" />
            <ellipse cx="44" cy="36" rx="6" ry="6.8" fill="#ffbe88" />
            <path d="M38 38q-3-10 6-10 9 0 6 10l-3-6q-3 3-8 2Z" fill="#392a31" />
          </g>
        </>;

      case "bill-splitter":
        return <>
          <g transform="rotate(-11 32 28)">
            <rect x="7" y="11" width="50" height="33" rx="5" fill={edge} />
            <rect x="7" y="9" width="50" height="33" rx="5" fill={face} stroke="#bcffe7" />
            <path d="M17 13h30q0 6 6 6v13q-6 0-6 6H17q0-6-6-6V19q6 0 6-6Z" fill="none" stroke="#c7ffe1" strokeWidth="1.6" />
            <circle cx="32" cy="25.5" r="10" fill={edge} />
            <path d="M32 19v5m0 0-6 6m6-6 6 6m-8 0h-4v-4m8 4h4v-4" stroke="white" strokeWidth="2" fill="none" />
          </g>
          <g filter={shadow}>
            {[19, 46].map((x, i) => <g key={x} transform={`translate(${x} 46)`}>
              <circle cy="1" r="11" fill={edge} />
              <circle r="11" fill={i ? gold : face} stroke="white" strokeWidth="1.5" />
              <circle cy="-3" r="3.5" fill="white" />
              <path d="M-6 7q0-6 6-6t6 6Z" fill="white" />
            </g>)}
          </g>
        </>;
    }
  }

  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 64 64" width="64" height="64" className="size-full" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        {gradient("coat", colors)}
        {gradient("paper", ["#fff", "#f5faff", "#ceddec"])}
        {gradient("gold", ["#fff4b1", "#ffcb44", "#ee8312"])}
        {(id === "invoice-generator" || id === "photo-studio") && gradient("rim", ["#fff", "#9ab6c8", "#f3fbff", "#7893a7", "#ddebf2"])}
        <radialGradient id={key + "base"}>
          <stop stopColor="#09213f" stopOpacity=".32" />
          <stop offset="1" stopColor="#09213f" stopOpacity="0" />
        </radialGradient>
        <filter id={key + "shadow"} x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
          <feDropShadow dx="0" dy="2" stdDeviation="1.6" floodColor="#0a1d36" floodOpacity=".35" />
        </filter>
      </defs>
      <ellipse cx="32" cy="56" rx="28" ry="5" fill={paint("base")} />
      {art()}
    </svg>
  );
}

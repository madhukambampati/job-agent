import { useId } from "react";

// Static paths keep the small details crisp at any card width.
function repeat(n: number, draw: (i: number) => string) {
  return Array.from({ length: n }, (_, i) => draw(i)).join("");
}

const dust = repeat(132, i => `M${(i * 83) % 460} ${(i * i * 13 + i * 11) % 199}h${i % 9 ? 0.3 : 1}`);
const glint = "M0-8Q.4-.5 7 0Q.4.4 0 8Q-.4.4-7 0Q-.4-.5 0-8Z";
const ribbon = "M-12 144C87 163 124 16 228 79S345 205 476 60";
const orbit = "M-128 0a128 51 0 0 0 256 0";
const trees = repeat(108, i => {
  const x = i * 4.4, h = Math.round(10 + Math.abs(230 - x) * (0.2 + (i * 53 % 17) / 100));
  return `M${Math.round(x)} ${206 - h}l-6 ${h}h12Z`;
});

function Scene({ id, prefix }: { id: string; prefix: string }) {
  const ink = (name: string) => `url(#${prefix}-${name})`;
  const paint = (name: string, colors: string, type: "down" | "slant" | "light" | "sphere" = "down") => {
    const stops = colors.split(" ").map((color, i, list) => (
      <stop key={i} offset={i / (list.length - 1)} stopColor={`#${color}`} />
    ));
    const uid = prefix + "-" + name;
    if (type === "light" || type === "sphere") {
      return <radialGradient id={uid} cx={type === "sphere" ? ".32" : ".5"} cy={type === "sphere" ? ".22" : ".5"} r={type === "sphere" ? ".83" : ".5"}>{stops}</radialGradient>;
    }
    return <linearGradient id={uid} x2={type === "slant" ? 1 : 0} y2="1">{stops}</linearGradient>;
  };
  const sky = <rect width="460" height="200" fill={ink("sky")} />;
  const stars = <path d={dust} stroke="white" opacity=".66" strokeLinecap="round" />;

  if (id === "video-studio") return <>
    <defs>
      {paint("sky", "0b092d 47297f c24e9b ff9277")}
      {paint("haze", "ffab54 ff396e00", "light")}
      {paint("sun", "fffac4 ffd053 ff6d58 ff308c")}
      {paint("ground", "7d247b 301762 0c0831")}
      <clipPath id={prefix + "-disc"}><circle cx="230" cy="87" r="54" /></clipPath>
    </defs>
    {sky}{stars}
    <ellipse cx="230" cy="92" rx="192" ry="118" fill={ink("haze")} />
    <path d={glint} transform="translate(326 43)" fill="white" />
    <path clipPath={ink("disc")} fill={ink("sun")} d="M170 30h120v47H170Zm0 49h120v8H170Zm0 11h120v7H170Zm0 11h120v6H170Zm0 11h120v5H170Zm0 11h120v4H170Z" />
    <path fill="#6a277b" d="M0 82L57 61 93 92 117 85 170 116 188 111 230 130 290 104 307 107 356 75 403 97 460 54V150H0Z" />
    <path fill="#251248" d="M0 56L54 100 83 86 138 119 170 117 230 133 286 124 324 105 344 111 420 63 460 84V156H0Z" />
    <path fill="#100929" d="M0 67L81 124 108 114 191 134 308 127 357 120 402 95 460 72V147H0Z" />
    <path fill="#ba47b9" opacity=".72" d="M0 56L54 100 30 87ZM83 86L138 119 101 102ZM344 111L420 63 388 89ZM324 105L286 124 313 113Z" />
    <path d="M0 138L230 129 460 138V200H0Z" fill={ink("ground")} />
    <path fill="none" stroke="#e165ff" opacity=".7" strokeWidth=".8" d={repeat(19, i => `M230 129L${(i - 9) * 63 + 230} 202`) + repeat(7, i => `M0 ${134 + 1.7 * i * i}h460`)} />
    <ellipse cx="230" cy="131" rx="131" ry="5" fill={ink("haze")} />
  </>;

  if (id === "design-studio") return <>
    <defs>
      {paint("sky", "106960 052936 011721", "sphere")}
      {paint("orb", "fffee2 ffd064 f77b12 b94305 672c14", "sphere")}
      {paint("jade", "cdffef 36e8be 068b82 053842 012128", "sphere")}
      {paint("ring", "ddffea 12c8ae 01414c 09a69b 8bffcd", "slant")}
      {paint("rim", "e2fbc8 f7ac33 ffefbf 863b16", "slant")}
    </defs>
    {sky}
    <g fill="none" stroke="#61f7ce" opacity=".25">
      <path d={repeat(18, i => `M-50 ${205 + i * 5}Q122 ${69 + i * 10} ${84 + i * 12} -20`)} />
    </g>
    <circle cx="405" cy="196" r="105" fill={ink("jade")} />
    <circle cx="386" cy="44" r="15" fill={ink("orb")} />
    <circle cx="63" cy="145" r="23" fill={ink("orb")} />
    <g transform="translate(227 103) rotate(-22)">
      <ellipse rx="175" ry="76" fill="none" stroke={ink("rim")} strokeWidth="2" />
      <ellipse rx="128" ry="51" fill="none" stroke={ink("ring")} strokeWidth="45" />
      <circle cy="-14" r="68" fill={ink("orb")} />
      <path d={orbit} fill="none" stroke={ink("ring")} strokeWidth="45" />
      <path d={orbit} fill="none" stroke={ink("rim")} strokeWidth="3" />
      <path d="M-106 0a106 30 0 0 0 212 0" fill="none" stroke="#ceffed" opacity=".78" />
    </g>
    <circle cx="104" cy="196" r="40" fill={ink("jade")} />
  </>;

  if (id === "photo-studio") return <>
    <defs>
      {paint("sky", "2b5584 f9a872 ffe59d 685280")}
      {paint("light", "fff8bc ffb24500", "light")}
      {paint("peak", "102145 254673 6087af")}
      {paint("sunlit", "fffde6 ffc884 ca7070")}
    </defs>
    {sky}
    <ellipse cx="295" cy="80" rx="150" ry="98" fill={ink("light")} />
    <circle cx="295" cy="80" r="31" fill="#fff5cd" />
    <path fill="#fff1c4" opacity=".53" d="M222 51l74-2 19-4 109 6ZM2 71l84-4 29 4 63 3Z" />
    <path fill="#bc7682" d="M0 93l50 17 49-41 22 19 18-6 168 39 56-56 17 17 44-28 36 27V200H0Z" />
    <path fill={ink("peak")} d="M0 144L95 93 121 105 150 79 163 77 203 30 214 45 220 44 238 66 244 65 280 104 303 113 333 85 353 106 395 84 460 139V200H0Z" />
    <path fill={ink("sunlit")} d="M203 30L214 45 220 44 238 66 244 65 280 104 303 113 346 149 256 114 242 93 248 111 226 89 229 77 211 56ZM333 85L353 106 348 103 361 120 336 105ZM395 84L432 116 411 105 412 113 397 104Z" />
    <path fill="#dee8f1" d="M203 30L198 54 187 59 193 62 167 78 179 77 160 95 139 103 147 92 121 105 150 79 163 77ZM200 64l-4 17-23 17 10-15ZM95 93l26 12-17-1-7 12-3-12-23 7ZM333 85l-6 14-24 14Z" />
    <path fill="#8aaed0" d="M184 72L145 120 171 105 162 117 216 84 191 114 98 150ZM199 53L199 36 209 64 207 86Z" />
    <path fill="#243758" d="M0 92L58 104 103 136 170 127 242 166 330 135 401 121 460 82V200H0Z" />
    <g fill="#081a32">
      <path d="M0 133L53 146 156 179 249 194 383 151 460 126V200H0Z" />
      <path d={trees} />
    </g>
    <path d="M115 46q5 0 8 5 1-5 7-8m-33 1q3 0 5 3 1-3 5-4m10-11q3 0 5 3 0-3 4-4" fill="none" stroke="#372a44" strokeWidth="1.5" />
  </>;

  if (id === "audio-studio") return <>
    <defs>
      {paint("sky", "0b527c 101b58 030c24", "sphere")}
      {paint("line", "285ee9 48fff9 caffff 12c8ff 5444ef", "slant")}
      {paint("glow", "00e4ff 008aff00", "light")}
    </defs>
    {sky}{stars}
    <ellipse cx="245" cy="96" rx="242" ry="80" fill={ink("glow")} opacity=".38" />
    <g fill="none" strokeLinecap="round">
      <path stroke="#57efff" strokeWidth="2" opacity=".37" d={repeat(76, i => {
        const h = Math.round(2 + (1 - Math.abs(i - 38) / 38) * (i * 83 % 87));
        return `M${i * 6} ${100 - h}v${h * 2}`;
      })} />
      {[1, -1].map(sign => <g key={sign} transform={`translate(0 100) scale(1 ${sign})`} stroke={ink("line")}>
        <path strokeWidth=".8" opacity={sign === 1 ? .8 : .46} d={repeat(23, i => `M-5 ${i - 18}C85 ${110 - 4 * i} 134 ${-192 + 8 * i} 220 ${-24 + i * 3}S366 ${-127 + 8 * i} 470 ${-4 + i}`)} />
        <path strokeWidth="2" d="M-5-18C85 110 134-192 220-24S366-127 470-4" />
        <path stroke="white" strokeWidth="2" strokeDasharray=".2 6" d="M-5-27C85 105 134-209 220-33S366-143 470-13" />
      </g>)}
    </g>
    <path d={glint} transform="translate(261 78)" fill="white" />
  </>;

  // Creator Hub
  return <>
    <defs>
      {paint("sky", "cd5a12 652000 1d0b15", "sphere")}
      {paint("glow", "ffbb38 f4780000", "light")}
      {paint("film", "381019 94310a 24091a 6b230a", "slant")}
      {paint("gold", "fffac9 ffa82a ffef93 c84902 f48312", "slant")}
      {paint("wall", "a33c06 ff9c14 642010 e44e0a")}
    </defs>
    {sky}{stars}
    <ellipse cx="244" cy="95" rx="215" ry="157" fill={ink("glow")} />
    <g fill="none">
      <path d={ribbon} stroke={ink("gold")} strokeWidth="67" />
      <path d={ribbon} stroke={ink("film")} strokeWidth="63" />
      <path d={ribbon} stroke="#ffaf41" strokeWidth="55" strokeDasharray="6 6" />
      <path d={ribbon} stroke={ink("film")} strokeWidth="41" />
      <path d={ribbon} stroke="#ffac38" strokeWidth="41" strokeDasharray="1 59" opacity=".56" />
    </g>
    <g transform="translate(229 100) rotate(-9)" fill="none" strokeLinejoin="round">
      <path d="M-39-57L58 0-39 57Z" transform="translate(5 9)" stroke={ink("wall")} strokeWidth="29" />
      <path d="M-39-57L58 0-39 57Z" stroke="#ffed9e" strokeWidth="29" />
      <path d="M-39-57L58 0-39 57Z" stroke={ink("gold")} strokeWidth="26" />
    </g>
    <g fill="#fffabc">
      <path d={glint} transform="translate(310 57) scale(2)" />
      <path d={glint} transform="translate(333 38)" />
      <path d={glint} transform="translate(143 139) scale(1.6)" />
    </g>
  </>;
}

/** Decorative only. Scoped paint IDs allow two instances of a card on one page. */
export default function StudioArt({ id }: { id: string }) {
  const prefix = useId();
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 460 200" preserveAspectRatio="xMidYMid slice" className="pointer-events-none block h-full w-full">
      <Scene id={id} prefix={prefix} />
    </svg>
  );
}

import { useId } from "react";
import type { Niche } from "./library";

const ink="#0f2040", sea="#0b7777", mint="#79e2ca", sun="#ffb82e", cream="#fff5d9", vermilion="#ed674b";
const sky:Record<Niche,string>={travel:"#89d8d7",craft:"#f7c367",kitchen:"#eda576",creator:"#59bfb4",tech:"#214669",study:"#9dd6cc",fitness:"#f28759",education:"#27677c",money:"#81c4bb",family:"#f7c56a",beauty:"#f2b9ac",product:"#83b8cc"};
function Subject({kind}:{kind:Niche}) {
  switch(kind){
    case "travel":return <>
      <circle cx="190" cy="61" r="41" fill={sun}/>
      <path fill={cream} d="M0 89h137l-61-5-20-8zm211-49h149l-57-8-30 4z"/>
      <path fill="#327a88" d="M0 52l105 70 32-32 35 28 45-53 36 29 47-54 60 10v150H0"/>
      <path fill="#155066" d="M0 67l106 67 60-18 18 8 81-40 28 1 67-31v146H0"/>
      <path fill={mint} d="M0 129h360v71H0"/>
      <path fill={cream} d="M157 138h81l-44 4zm0 15h96l-62 4zm33 17h112l-67 3z"/>
      <path fill={ink} d="M0 100l64 22 29 24 54 12 37 42H0zm360-5-39 15-22 32-56 25-12 33h129"/>
      {[20,42,78,323,352,284].map((x,i)=><path key={x} transform={'translate('+x+' '+(62+i%3*27)+')'} d="M0 0L-10 32h5l-10 23h9l-13 25h38L5 54h10L5 32h5Z" fill={ink}/>)}
      <path d="M198 114v30h-19z" fill={cream}/><path d="M200 123v21h12zm-25 24h39l-6 5h-27z" fill={vermilion}/>
    </>;
    case "craft": return <g transform="translate(183 107) rotate(-12)">
      <path fill={ink} d="M-64-22L0-59 67-22V43L0 78-64 42Z"/>
      <path fill={cream} d="M-64-22L0-59 67-22 0 13Z"/>
      <path fill={sea} d="M0 13l67-35v65L0 78Z"/>
      <path fill="none" stroke={vermilion} strokeWidth="15" d="M-32 60V-4l65-36m-66 0L33-4v64"/>
      <path fill="none" stroke={vermilion} strokeWidth="8" d="M0-22C-80-26-35-97 0-22c58-89 67 4 0 0Z"/>
      <path fill={cream} d="M-6-14 27-4 45 30 9 45-7 6Z"/><circle cy="-4" r="4" fill={ink}/>
      <path stroke={sea} strokeWidth="3" d="M10 17 27 9m-13 16 12-6"/>
    </g>;
    case "kitchen":return <g transform="translate(182 98)">
      <circle cy="9" r="88" fill={ink}/><circle r="86" fill={cream}/><circle r="73" fill={sea}/><circle r="65" fill="#fdca60"/>
      {[-28,-14,0,14,28].map(y=><path key={y} d={'M-51 '+y+' q19 -23 42 1 t55 1'} stroke="#c97432" strokeWidth="6" fill="none"/>)}
      <ellipse cx="-25" cy="-15" rx="31" ry="29" fill="white"/><circle cx="-23" cy="-15" r="16" fill={sun}/>
      <path fill={sea} d="M-44 15q41-11 46 29-35 10-46-29M-3 8q24-41 45-26-4 25-45 26"/>
      {[0,1,2].map(i=><circle key={i} cx={30+i*5} cy={26-i*25} r="13" fill={vermilion} stroke={cream} strokeWidth="2"/>)}
      <path d="M24 22 123-94M35 26 142-79" stroke={ink} strokeWidth="6" strokeLinecap="round"/>
    </g>;
    case "creator":return <g transform="rotate(-9 180 100)">
      <rect x="103" y="80" width="160" height="96" rx="10" fill={ink}/><path fill={ink} d="M102 87 97 62l142-42 7 25z"/>
      {[0,1,2,3].map(i=><path key={i} fill={cream} transform={'translate('+i*36+' 0)'} d="M110 84h20l13 23h-20z"/>)}
      <g transform="rotate(-16 104 74)">{[0,1,2,3].map(i=><path key={i} fill={cream} transform={'translate('+i*36+' 0)'} d="M111 62h20l-12 23H99z"/>)}</g>
      <circle cx="109" cy="84" r="9" fill={sun}/><path d="M124 127h119m-119 24h119m-89-24v38m52-38v38" stroke={mint} fill="none" strokeWidth="3"/>
    </g>;
    case "tech":return <g transform="rotate(-7 180 102)">
      <rect x="94" y="35" width="168" height="115" rx="10" fill={ink} stroke={mint} strokeWidth="4"/>
      <path d="M110 62h136M115 81h56m-56 14h84m-84 14h28" stroke={mint} strokeWidth="5"/>
      <path fill={cream} d="M94 150h168l23 22H72Z"/><path fill={ink} d="M72 172h213l-8 8H79z"/>
      <path fill={sun} stroke={ink} strokeWidth="4" d="M211 78v58l14-13 14 24 12-8-14-24h22z"/>
    </g>;
    case "beauty":return <g transform="rotate(13 180 100)">
      <circle cx="201" cy="92" r="70" fill={cream}/><rect x="129" y="68" width="64" height="114" rx="16" fill={sea}/>
      <rect x="145" y="35" width="32" height="42" rx="5" fill={ink}/><path stroke={ink} strokeWidth="9" d="M137 32h66v8"/>
      <rect x="134" y="103" width="54" height="42" rx="4" fill={cream}/><circle cx="161" cy="123" r="13" fill={sun}/>
      <path fill={vermilion} d="M207 82l24-19v51h-24z"/><rect x="202" y="105" width="35" height="68" rx="3" fill={ink}/><path stroke={sun} strokeWidth="8" d="M202 124h35"/>
    </g>;
    case "fitness":return <g transform="rotate(-28 180 100)">
      <path stroke={cream} strokeWidth="19" d="M78 100h204"/>
      {[90,112,248,270].map(x=><rect key={x} x={x-10} y={x===90||x===270?66:48} width="21" height={x===90||x===270?68:104} rx="8" fill={ink} stroke={mint} strokeWidth="2"/>)}
      <path d="M174 53h29l-21 38h27l-53 63 14-47h-21z" fill={sun} stroke={ink} strokeWidth="3"/>
    </g>;
    case "money":return <g>
      {[0,1,2].map(i=><g key={i}>{Array.from({length:i+2},(_,j)=><g key={j} transform={'translate('+(120+i*61)+' '+(151-j*18)+')'}>
        <rect x="-30" width="60" height="17" rx="6" fill="#d67412" stroke={ink} strokeWidth="2"/>
        <ellipse rx="30" ry="9" fill={sun} stroke={ink} strokeWidth="2"/>
      </g>)}</g>)}
      <path d="M89 96l70-44 31 16 55-42m-35 2 35-2-3 30" stroke={ink} strokeWidth="9" fill="none"/>
    </g>;
    case "family":return <g stroke={ink} strokeWidth="4">
      <path d="M108 172V90h144v82z" fill={cream}/><path d="M88 97l92-76 92 76z" fill={vermilion}/>
      <rect x="163" y="118" width="34" height="54" rx="16" fill={sea}/><path d="M124 116h22v22h-22zm92 0h22v22h-22z" fill={mint}/>
      <circle cx="180" cy="67" r="13" fill={cream}/>
    </g>;
    case "study":return <g transform="rotate(-12 180 100)">
      <rect x="113" y="25" width="130" height="157" rx="10" fill={ink}/><rect x="124" y="19" width="124" height="156" rx="8" fill={cream}/>
      {[55,80,105,130,155].map(y=><path key={y} d={'M145 '+y+'h81m-117 0h22'} stroke={sea} strokeWidth="5"/>)}
      <path d="M167 144 258 36" stroke={vermilion} strokeWidth="17"/><path d="m162 137-8 22 20-10" fill={ink}/>
    </g>;
    case "education":return <g fill="none" stroke={cream} strokeWidth="3">
      {[0,60,120].map(r=><ellipse key={r} cx="180" cy="100" rx="88" ry="34" transform={'rotate('+r+' 180 100)'}/>)}
      <circle cx="180" cy="100" r="24" fill={sun}/><circle cx="247" cy="78" r="10" fill={mint}/><circle cx="137" cy="165" r="10" fill={vermilion}/>
    </g>;
    case "product": return <g transform="rotate(10 180 100)">
      <path stroke={ink} strokeWidth="18" d="M114 122V94a66 66 0 1 1 132 0v28" fill="none"/>
      <path stroke={cream} strokeWidth="4" d="M118 91a62 62 0 1 1 124 0" fill="none"/>
      {[99,211].map(x=><g key={x}><rect x={x} y="92" width="53" height="79" rx="24" fill={sun} stroke={ink} strokeWidth="5"/>
        <rect x={x+15} y="99" width="23" height="65" rx="11" fill={ink}/></g>)}
    </g>;
  }
}
export default function Art({kind,variant=0}:{kind:Niche;variant?:number}) {
  const id = useId();
  return <svg className="ch-art" aria-hidden="true" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs><pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill={ink} opacity=".16"/></pattern></defs>
    <rect width="360" height="200" fill={variant%3===1?sea:variant%3===2?"#f8bf64":sky[kind]}/>
    <path fill={cream} opacity=".24" d="M-40 240Q20-40 314-60L360 0Q85 45 60 257Z"/>
    <circle cx="345" cy="178" r="115" fill={'url(#'+id+')'}/>
    <circle cx="32" cy="11" r="83" fill={'url(#'+id+')'}/>
    <g className="ch-object"><Subject kind={kind}/></g>
    <path fill={cream} d="M73 53q0 18 16 18-16 0-16 19 0-19-16-19 16 0 16-18m217 29q0 11 12 11-12 0-12 12 0-12-12-12 12 0 12-11"/>
  </svg>;
}

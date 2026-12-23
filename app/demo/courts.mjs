// Pistas de baloncesto para las noticias de cantera, sin fotos identificables.
export function court(key){
  const [ink,wood,x,y,angle]={
    eskola:['#692abc','#7ab7ce',555,260,-26],
    harrobia:['#250841','#8441c4',355,218,23],
    campus:['#491882','#5796b6',558,306,65]
  }[key];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="540" viewBox="0 0 900 540">
    <defs>
      <linearGradient id="wood" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${ink}"/><stop offset="1" stop-color="${wood}"/></linearGradient>
      <pattern id="floor" width="198" height="54" patternUnits="userSpaceOnUse"><path fill="#fff" opacity=".045" d="M0 0H120V18H0ZM64 18H198V36H64ZM0 36H42V54H0Z"/><path stroke="#210834" opacity=".16" d="M0 0H198M0 18H198M0 36H198M120 0V18M64 18V36M42 36V54"/></pattern>
    </defs>
    <path fill="url(#wood)" d="M0 0H900V540H0Z"/>
    <g transform="translate(${x} ${y}) rotate(${angle})" stroke="#f4fbff" stroke-width="4" fill="none">
      <path d="M-400 0H400V-720H-400Z" fill="#44137b" fill-opacity=".4"/>
      <path d="M-354 0V-142A360 360 0 0 1 354 -142V0"/>
      <path d="M-131 0V-309H131V0Z" fill="#a2dfef" fill-opacity=".46"/>
      <circle cy="-309" r="96"/>
      <path d="M-67 -64V-84A67 67 0 0 1 67 -84V-64M-48 -64H48" stroke-width="6"/>
      <circle cy="-84" r="14" stroke="#38105d" stroke-width="6"/>
      <path fill="url(#floor)" stroke="none" d="M-940 -940H940V940H-940Z"/>
    </g>
  </svg>`;
}

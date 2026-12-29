export default function ReadingArt(){
  return <svg className="reading-art" viewBox="0 0 360 264" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="mist" x2="0" y2="1"><stop stopColor="#efe1c3"/><stop offset="1" stopColor="#fcf6e6"/></linearGradient>
      <linearGradient id="paper"><stop stopColor="#fffdf4"/><stop offset=".83" stopColor="#fffae9"/><stop offset="1" stopColor="#ddcfaa"/></linearGradient>
      <clipPath id="window"><path d="M66 207V131a114 114 0 0 1 228 0v76Z"/></clipPath>
      <g id="sprig" stroke="#37695e" strokeWidth="2">
        <path d="M0 0Q-2-52-28-94"/>
        <path fill="#498171" d="M-3-15Q-30-20-36-45Q-9-39-3-15M-13-51Q-39-61-42-78Q-21-73-13-51M-18-66Q-38-82-31-106Q-14-93-18-66"/>
        <path fill="#87a993" d="M-6-30Q-15-53 3-63Q10-47-6-30M-17-61Q-23-83-9-92Q-2-75-17-61"/>
      </g>
      <g id="page">
        <path d="M180 211Q146 188 64 194L92 141Q152 136 180 161Z" fill="url(#paper)" stroke="#c6b998"/>
        <path d="M180 211Q147 191 57 202M180 215Q139 195 55 205" stroke="#d3bc8b" strokeWidth="3"/>
        <path d="M101 156Q141 155 164 168M96 164Q134 163 164 176M91 172Q134 171 164 184M86 180Q130 178 163 192" stroke="#d2c8ab" strokeWidth="1.4" strokeLinecap="round"/>
      </g>
    </defs>
    <ellipse cx="180" cy="224" rx="148" ry="10" fill="#25594f" opacity=".1"/>
    <g clipPath="url(#window)">
      <path fill="url(#mist)" d="M60 10h240v208H60z"/>
      <circle cx="211" cy="80" r="29" fill="#e88b56"/>
      <path d="M61 110L112 75L142 99L156 90L201 119L255 84L298 118V180H60Z" fill="#b3c7ae"/>
      <path d="M60 98Q87 82 133 117T205 125Q239 94 300 96V163H60Z" fill="#7ba498"/>
      <path d="M56 121Q97 101 139 131T219 130T314 108V199H56Z" fill="#467d70"/>
      <path d="M177 126Q262 128 210 135T262 146L160 160L135 153Q232 144 189 140T206 131Z" fill="#eee8cb"/>
      <path d="M92 66H136M120 71H151M232 80H276M223 85H248" stroke="#fff9e8" strokeWidth="3" strokeLinecap="round"/>
      <path d="M147 51q6 0 9 5q4-6 10-6m-1 15q4 0 7 4q2-4 7-4" stroke="#365f55" strokeWidth="1.8" strokeLinecap="round"/>
    </g>
    <use href="#sprig" transform="translate(84 200) rotate(-17)"/>
    <use href="#sprig" transform="translate(276 202) scale(-1 1) rotate(-13)"/>
    <path fill="#143e38" d="M45 204L80 146L178 176L281 146L316 206L311 214Q243 201 193 222Q179 232 165 222Q125 205 49 214Z"/>
    <path fill="#f5e4bb" d="M49 208L86 145L180 166L275 145L311 208Q230 198 180 219Q123 198 49 208"/>
    <use href="#page"/><use href="#page" transform="translate(360) scale(-1 1)"/>
    <path fill="#d77142" d="M213 147L222 145L243 231L231 225L225 236Z"/>
    <path d="M61 65v16M53 73h16M304 76v16M296 84h16" stroke="#d5a35d" strokeWidth="2" strokeLinecap="round"/>
  </svg>
}

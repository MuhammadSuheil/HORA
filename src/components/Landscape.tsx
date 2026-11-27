/** Local vector artwork; no remote images or runtime requests. */
export function Landscape() {
  return <svg className="landscape" viewBox="0 0 550 300" fill="none" aria-hidden="true">
    <defs><pattern id="paper-grain" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".55" fill="#ffffff" opacity=".22"/></pattern><clipPath id="landscape-clip"><rect width="550" height="300" rx="8"/></clipPath></defs>
    <g clipPath="url(#landscape-clip)"><circle cx="385" cy="83" r="53" fill="#edca85"/><circle cx="385" cy="83" r="67" stroke="#e5cda3" strokeDasharray="2 7"/>
      <path d="M70 256L242 63L438 300H70Z" fill="#b7c7b5"/><path d="M242 63L438 300H292L219 96Z" fill="#8ca894"/>
      <path d="M243 63L210 99L233 92L251 110L264 90Z" fill="#f5f1e4"/>
      <path d="M190 300L378 138L550 284V300Z" fill="#739683"/><path d="M378 138L550 284V300H431L350 162Z" fill="#4c7566"/>
      <path d="M0 260C105 173 158 218 241 257C326 297 390 224 550 244V300H0Z" fill="#43675b"/>
      <path d="M0 299C96 267 207 256 310 281C393 301 482 270 550 261V300H0Z" fill="#2c5146"/>
      <path d="M316 300C275 280 260 271 286 262C318 251 356 254 364 239" stroke="#d7bf90" strokeWidth="12"/>
      <g stroke="#24493d" strokeWidth="4"><path d="M106 236V143M74 193L106 166L136 193M80 209L106 184L134 209M86 223L106 206L127 223"/><path d="M467 265V180M442 223L467 199L491 223M442 240L467 216L490 240"/></g>
      <path d="M100 91L108 85L116 91M123 78L131 72L139 78" stroke="#6f897b" strokeWidth="2" strokeLinecap="round"/>
      <rect width="550" height="300" fill="url(#paper-grain)"/>
    </g>
  </svg>;
}

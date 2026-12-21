// Face-in-hole holiday costumes. Avatar.svg(face, costume, emoji) returns an SVG string.
// The face sits in a circle at (100,112) r=50 inside a 200x240 viewBox.
const Avatar = (() => {
  const CX=100, CY=112, R=50;
  const COSTUMES = {
    santa: { name:'Santa', back:`
        <path d="M20 240 Q30 175 100 168 Q170 175 180 240Z" fill="#c8102e"/>
        <rect x="92" y="190" width="16" height="50" fill="#fff"/>`,
      front:`
        <path d="M52 140 Q58 205 100 214 Q142 205 148 140 Q140 168 120 160 Q100 172 80 160 Q60 168 52 140Z" fill="#f4f4f4" stroke="#ddd" stroke-width="2"/>
        <path d="M78 150 Q100 140 122 150 Q110 158 100 152 Q90 158 78 150Z" fill="#fff"/>
        <path d="M48 76 Q60 20 120 18 Q160 22 172 70 L150 78 Q140 48 118 46 Q78 48 72 84Z" fill="#c8102e"/>
        <circle cx="172" cy="74" r="13" fill="#fff"/>
        <rect x="42" y="68" width="116" height="24" rx="12" fill="#fff"/>` },
    elf: { name:'Elf', back:`
        <path d="M20 240 Q30 178 100 170 Q170 178 180 240Z" fill="#1f8a3a"/>
        <path d="M58 168 L72 192 L86 170 L100 194 L114 170 L128 192 L142 168Z" fill="#c8102e"/>
        <path d="M54 104 L18 82 L50 126Z" fill="#f2c9a5" stroke="#d9a982" stroke-width="2"/>
        <path d="M146 104 L182 82 L150 126Z" fill="#f2c9a5" stroke="#d9a982" stroke-width="2"/>`,
      front:`
        <path d="M50 78 Q90 -10 168 10 Q120 22 150 78Z" fill="#1f8a3a"/>
        <path d="M100 26 L118 18 L124 34 L106 40Z" fill="#c8102e"/>
        <circle cx="170" cy="12" r="9" fill="#ffcf40"/>
        <rect x="44" y="70" width="112" height="18" rx="9" fill="#c8102e"/>
        <circle cx="72" cy="190" r="6" fill="#ffcf40"/><circle cx="128" cy="190" r="6" fill="#ffcf40"/>` },
    reindeer: { name:'Reindeer', back:`
        <path d="M20 240 Q30 176 100 168 Q170 176 180 240Z" fill="#8b5a2b"/>
        <path d="M60 70 Q40 30 50 6 M50 40 Q30 34 22 18 M54 56 Q36 56 26 46" stroke="#6b3f17" stroke-width="9" fill="none" stroke-linecap="round"/>
        <path d="M140 70 Q160 30 150 6 M150 40 Q170 34 178 18 M146 56 Q164 56 174 46" stroke="#6b3f17" stroke-width="9" fill="none" stroke-linecap="round"/>
        <ellipse cx="44" cy="96" rx="20" ry="10" transform="rotate(-25 44 96)" fill="#8b5a2b"/>
        <ellipse cx="156" cy="96" rx="20" ry="10" transform="rotate(25 156 96)" fill="#8b5a2b"/>`,
      front:`
        <circle cx="100" cy="128" r="9" fill="#e0102e" stroke="#fff" stroke-width="2" opacity=".95"/>
        <path d="M70 176 Q100 196 130 176" stroke="#c8102e" stroke-width="10" fill="none"/>
        <circle cx="100" cy="194" r="9" fill="#ffcf40"/>` },
    snowman: { name:'Snowman', back:`
        <circle cx="100" cy="200" r="42" fill="#f4f8ff" stroke="#cfe0f5" stroke-width="3"/>
        <circle cx="100" cy="196" r="5" fill="#222"/><circle cx="100" cy="216" r="5" fill="#222"/>`,
      front:`
        <path d="M58 166 Q100 186 142 166 L142 178 Q100 198 58 178Z" fill="#c8102e"/>
        <path d="M120 176 L130 206 L114 206Z" fill="#c8102e"/>
        <rect x="48" y="58" width="104" height="12" rx="4" fill="#222"/>
        <rect x="66" y="8" width="68" height="54" rx="4" fill="#222"/>
        <rect x="66" y="44" width="68" height="10" fill="#c8102e"/>` },
    gingerbread: { name:'Gingerbread', back:`
        <path d="M30 240 Q40 172 100 168 Q160 172 170 240Z" fill="#b5651d"/>
        <path d="M60 196 q10 -8 20 0 q10 8 20 0 q10 -8 20 0 q10 8 20 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>
        <circle cx="100" cy="218" r="6" fill="#2ec27e"/><circle cx="100" cy="236" r="6" fill="#c8102e"/>`,
      front:`
        <circle cx="${CX}" cy="${CY}" r="${R+3}" fill="none" stroke="#b5651d" stroke-width="12"/>
        <circle cx="${CX}" cy="${CY}" r="${R+3}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="8 7"/>
        <path d="M78 164 L100 176 L122 164 L122 186 L100 176 L78 186Z" fill="#c8102e"/>` },
    angel: { name:'Angel', back:`
        <path d="M70 180 Q10 150 6 210 Q40 200 70 214Z" fill="#fff" stroke="#ddd" stroke-width="2"/>
        <path d="M130 180 Q190 150 194 210 Q160 200 130 214Z" fill="#fff" stroke="#ddd" stroke-width="2"/>
        <path d="M30 240 Q40 176 100 168 Q160 176 170 240Z" fill="#f7f1ff"/>`,
      front:`
        <ellipse cx="100" cy="40" rx="46" ry="11" fill="none" stroke="#ffcf40" stroke-width="7"/>
        <path d="M70 172 Q100 186 130 172" stroke="#ffcf40" stroke-width="5" fill="none"/>` },
  };
  // Art made in Canva (face-in-hole, transparent hole centered at the face circle). SVG above is the fallback.
  const PNG={santa:'img/costumes/santa.png', elf:'img/costumes/elf.png', reindeer:'img/costumes/reindeer.png', snowman:'img/costumes/snowman.png', gingerbread:'img/costumes/gingerbread.png', angel:'img/costumes/angel.png'};
  for(const k in PNG) if(COSTUMES[k]) COSTUMES[k].png=PNG[k]+'?v=1';
  // Whole-figure versions (nothing cropped) for the big win/lose pop-up; x,y,r = face hole in the 200x240 box
  const FULL={santa:{x:98,y:93.5,r:40.2}, elf:{x:99.5,y:127,r:44.6}, reindeer:{x:99.8,y:100.8,r:29.8}, snowman:{x:99.8,y:91.4,r:32.1}, gingerbread:{x:99.9,y:70.8,r:35.5}, angel:{x:100,y:84.5,r:34.3}};
  for(const k in FULL) if(COSTUMES[k]) COSTUMES[k].full=Object.assign({png:'img/costumes/'+k+'-full.png?v=1'},FULL[k]);
  const LIST = Object.keys(COSTUMES);
  let n=0;
  // hole=true: leave the face circle empty (live camera preview sits behind it)
  function svg(face, costume, emoji, hole, full){
    const c = COSTUMES[costume] || COSTUMES.santa; const id='av'+(++n)+Math.random().toString(36).slice(2,6);
    if(full && c.full && !hole){ const f=c.full;
      const inner = face ? `<image href="${face}" x="${f.x-f.r}" y="${f.y-f.r}" width="${f.r*2}" height="${f.r*2}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>`
        : `<circle cx="${f.x}" cy="${f.y}" r="${f.r}" fill="#ffe7c4"/><text x="${f.x}" y="${f.y+2}" font-size="${f.r*1.1}" text-anchor="middle" dominant-baseline="middle">${U.esc(emoji||'😀')}</text>`;
      return `<svg class="avatar" viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="${id}"><circle cx="${f.x}" cy="${f.y}" r="${f.r}"/></clipPath></defs>${inner}<image href="${f.png}" x="0" y="0" width="200" height="240"/></svg>`; }
    const r = c.png ? 57 : R; // PNG holes are a bit larger; the costume masks the rest
    const inner = hole ? '' : face
      ? `<image href="${face}" x="${CX-r}" y="${CY-r}" width="${r*2}" height="${r*2}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>`
      : `<circle cx="${CX}" cy="${CY}" r="${r}" fill="#ffe7c4"/><text x="${CX}" y="${CY+2}" font-size="64" text-anchor="middle" dominant-baseline="middle">${U.esc(emoji||'😀')}</text>`;
    return `<svg class="avatar" viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="${id}"><circle cx="${CX}" cy="${CY}" r="${c.png?57:R}"/></clipPath></defs>
      ${c.png ? `${inner}<image href="${c.png}" x="0" y="0" width="200" height="240"/>` : `${c.back}${inner}<circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="#0003" stroke-width="2"/>${c.front}`}</svg>`;
  }
  // Crop an image (File/Blob or <img>) to a square face JPEG data URL. view={x,y,z}: center as 0..1 fraction, zoom >=1.
  function crop(img, view, size=240){
    const cv=document.createElement('canvas'); cv.width=cv.height=size; const g=cv.getContext('2d');
    const w=img.naturalWidth||img.width, h=img.naturalHeight||img.height, s=Math.min(w,h)/(view.z||1);
    const sx=Math.max(0,Math.min(w-s, view.x*w-s/2)), sy=Math.max(0,Math.min(h-s, view.y*h-s/2));
    g.drawImage(img, sx, sy, s, s, 0, 0, size, size);
    return cv.toDataURL('image/jpeg', .8);
  }
  return { svg, crop, COSTUMES, LIST };
})();

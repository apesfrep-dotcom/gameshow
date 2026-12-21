// Your own music files (e.g. MP3s you own), kept in this browser's IndexedDB on this computer only.
const Tracks = (() => {
  const DB='fgs-music', ST='tracks';
  const open=()=>new Promise((res,rej)=>{ const r=indexedDB.open(DB,1); r.onupgradeneeded=()=>r.result.createObjectStore(ST,{keyPath:'id'}); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
  const tx=async(mode,fn)=>{ const db=await open(); return new Promise((res,rej)=>{ const t=db.transaction(ST,mode); const out=fn(t.objectStore(ST)); t.oncomplete=()=>res(out&&out.result!==undefined?out.result:out); t.onerror=()=>rej(t.error); }); };
  return {
    async add(files){ for(const f of files){ await tx('readwrite', s=>s.put({id:U.uid(), name:f.name.replace(/\.[a-z0-9]+$/i,''), blob:f, added:Date.now()})); } },
    async list(){ try{ const all=await tx('readonly', s=>s.getAll()); return (all||[]).sort((a,b)=>a.added-b.added); }catch(e){ return []; } },
    async remove(id){ await tx('readwrite', s=>s.delete(id)); },
  };
})();

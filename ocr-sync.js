/* Private OCR event rows only. Original images and raw OCR text stay on the device.
   State lives inside the existing authenticated planner record. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.OcrEventSync=api;})(typeof globalThis==="object"?globalThis:this,function(){
  "use strict";
  const fields=["name","rank","type","startDate","endDate","week","alternate","beforeOCR","original","source"];
  const groups=["S1～S3","A1～A3","B1～B3","C4～C5","D～C3"];
  const validScope=k=>typeof k==="string"&&/^(?:20\d{2}|2100)-(0[1-9]|1[0-2])\//.test(k)&&groups.includes(k.slice(8));
  function clean(rows){
    if(!Array.isArray(rows))return [];
    return rows.filter(r=>r&&typeof r.name==="string"&&r.name.trim()&&r.source!=="demo").map(r=>{
      const o={};for(const k of fields)o[k]=typeof r[k]==="string"?r[k]:"";
      // Preserve the explicit official link without publishing any OCR record.
      if(r.official&&typeof r.official==="object"&&typeof r.official.eventId==="string")o.official=r.official;
      o.confirmed=r.confirmed===true;o.skipAuto=r.skipAuto===true;return o;
    });
  }
  const key=r=>JSON.stringify(clean([r])[0]||null), equal=(a,b)=>JSON.stringify(clean(a))===JSON.stringify(clean(b));
  // Multiset three-way merge: local additions are preserved, removed base rows
  // are subtracted only from identical remote records; unrelated new rows survive.
  function merge(base,local,remote){
    base=clean(base);local=clean(local);remote=clean(remote);
    const count=a=>{const m=new Map();for(const r of a){const k=key(r);m.set(k,(m.get(k)||0)+1);}return m;};
    const b=count(base),l=count(local),r=count(remote);
    const target=new Map();
    for(const k of new Set([...b.keys(),...l.keys(),...r.keys()])){
      const bv=b.get(k)||0,lv=l.get(k)||0,rv=r.get(k)||0;
      // Concurrent identical additions aren't duplicated. Only local changes
      // relative to the acknowledged baseline can delete remote rows.
      target.set(k,lv===bv?rv:lv>bv?Math.max(rv,lv):Math.max(0,rv-(bv-lv)));
    }
    const out=[];for(const row of [...remote,...local]){const k=key(row),n=target.get(k)||0;if(n){out.push(row);target.set(k,n-1);}}
    return out;
  }
  function state(raw){
    const scopes={},decisions={};
    if(raw&&typeof raw==="object"){
      for(const [k,v] of Object.entries(raw.scopes||{}))if(validScope(k)&&Array.isArray(v))scopes[k]=clean(v);
      for(const [k,v] of Object.entries(raw.decisions||{}))if(typeof k==="string"&&(v==="hide"||v==="keep"))decisions[k]=v;
    }
    return {scopes,decisions};
  }
  const decisionKey=(scope,row)=>JSON.stringify([scope,row.name,row.rank,row.type,row.startDate,row.endDate,row.week||""]);
  const placeholder=name=>/[?？]{2,}|[×✕xＸ]\s*[?？]|コラボ\s*(?:未定|未公開|近日公開)|シークレット|coming\s*soon/i.test(String(name||"").normalize("NFKC"));
  function sameSlot(row,o,rankBounds){
    const a=rankBounds(row.rank||""),b=rankBounds(o.rank||"");
    return Boolean(a&&b&&a[0]===b[0]&&a[1]===b[1]&&row.startDate&&row.endDate&&row.startDate===o.startDate&&row.endDate===o.endTime?.slice(0,10)&&["達成","ランキング","複合"].includes(row.type)&&row.type===o.type);
  }
  return {clean,key,equal,merge,state,validScope,decisionKey,placeholder,sameSlot};
});

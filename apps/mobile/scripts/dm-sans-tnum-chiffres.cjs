// Copie DM Sans : la fonctionnalité tnum ne garde que les CHIFFRES (U+0030-0039). Espace, point, virgule, deux-points et point-virgule
// gardent leur chasse normale (substitution identité, écrite en place : la taille et les décalages du fichier ne changent pas).
const fs=require('fs');const [src,dst]=process.argv.slice(2);const b=Buffer.from(fs.readFileSync(src));
const tables={};const nt=b.readUInt16BE(4);for(let i=0;i<nt;i++){const o=12+16*i;tables[b.toString('latin1',o,o+4)]={rec:o,off:b.readUInt32BE(o+8),len:b.readUInt32BE(o+12)};}
const cm=tables.cmap.off;const map={};
for(let i=0;i<b.readUInt16BE(cm+2);i++){const pid=b.readUInt16BE(cm+4+8*i),eid=b.readUInt16BE(cm+6+8*i),so=cm+b.readUInt32BE(cm+8+8*i);
 if(b.readUInt16BE(so)!==4||pid!==3||eid!==1)continue;const segX2=b.readUInt16BE(so+6);const ends=so+14,starts=ends+segX2+2,deltas=starts+segX2,ros=deltas+segX2;
 for(let s=0;s<segX2/2;s++){const e=b.readUInt16BE(ends+2*s),st=b.readUInt16BE(starts+2*s),d=b.readInt16BE(deltas+2*s),ro=b.readUInt16BE(ros+2*s);
  for(let c=st;c<=e&&c!==0xFFFF;c++){let g;if(ro===0)g=(c+d)&0xFFFF;else{g=b.readUInt16BE(ros+2*s+ro+2*(c-st));if(g)g=(g+d)&0xFFFF;}map[c]=g;}}}
const chiffres=new Set(Array.from({length:10},(_,i)=>map[0x30+i]));
const G=tables.GSUB.off;const fl=G+b.readUInt16BE(G+6),ll=G+b.readUInt16BE(G+8);const lookups=new Set();
for(let i=0;i<b.readUInt16BE(fl);i++){if(b.toString('latin1',fl+2+6*i,fl+6+6*i)!=='tnum')continue;const f=fl+b.readUInt16BE(fl+6+6*i);for(let k=0;k<b.readUInt16BE(f+2);k++)lookups.add(b.readUInt16BE(f+4+2*k));}
function cov(o){const fmt=b.readUInt16BE(o);const r=[];if(fmt===1){for(let i=0;i<b.readUInt16BE(o+2);i++)r.push(b.readUInt16BE(o+4+2*i));}else{for(let i=0;i<b.readUInt16BE(o+2);i++){const s=b.readUInt16BE(o+4+6*i),e=b.readUInt16BE(o+6+6*i);for(let g=s;g<=e;g++)r.push(g);}}return r;}
let neutralises=0,gardes=0;
for(const L of lookups){const lo=ll+b.readUInt16BE(ll+2+2*L);if(b.readUInt16BE(lo)!==1)throw new Error('lookup '+L+' pas de type 1');
 for(let k=0;k<b.readUInt16BE(lo+4);k++){const st=lo+b.readUInt16BE(lo+6+2*k);if(b.readUInt16BE(st)!==2)throw new Error('format 1 inattendu');
  cov(st+b.readUInt16BE(st+2)).forEach((g,i)=>{const a=st+6+2*i;if(chiffres.has(g)){gardes++;return;}if(b.readUInt16BE(a)!==g){b.writeUInt16BE(g,a);neutralises++;}});}}
if(gardes!==10)throw new Error('chiffres attendus 10, trouvés '+gardes);
// sommes de contrôle : table GSUB puis checkSumAdjustment de head
const somme=(o,l)=>{let s=0;for(let i=0;i<l;i+=4){s=(s+(i+4<=l?b.readUInt32BE(o+i):Buffer.concat([b.subarray(o+i,o+l),Buffer.alloc(4)]).readUInt32BE(0)))>>>0;}return s;};
const t=tables.GSUB;b.writeUInt32BE(somme(t.off,t.len),t.rec+4);
const h=tables.head.off;b.writeUInt32BE(0,h+8);b.writeUInt32BE((0xB1B0AFBA-somme(0,b.length))>>>0,h+8);
fs.writeFileSync(dst,b);console.log(dst.split(/[\/]/).pop(),'neutralisés',neutralises,'chiffres gardés',gardes);

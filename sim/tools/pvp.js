/* 11-14 망령 「학생들끼리 포텐셜 잘 활용하면서 배틀을 돌리고 로그 분석 후 승률이 높아지게 지시 로직을 다듬어」
   학생(미사그 캠퍼스, 각성체 2체) 총당 PvP. node tools/pvp.js [--n 4] [--shard 0/2] [--seed 1] [--only 이름,이름] [--skip 이름,이름] [--all (기본 제외 목록 없이)] [--log 이름:이름] [--polL 정책] [--polR 정책] [--out 파일]
   polL/polR: 한쪽만 새 지시 로직(opt.ai)으로 돌려 견주기 — ai=old|new */
"use strict";
const fs=require('fs'),path=require('path');const SIM=path.resolve(__dirname,'..');
const args=process.argv.slice(2);const opt={};for(let i=0;i<args.length;i++){const a=args[i];if(a.startsWith('--')){const k=a.slice(2);const v=args[i+1]&&!args[i+1].startsWith('--')?args[++i]:'1';opt[k]=v}}
const {load}=require('../lib/env.js');const W=load().win;const P=require('../lib/party.js');const BT=require('../lib/battle.js');
const snap=P.readSnap(opt.snap?path.resolve(opt.snap):path.join(SIM,'data','snapshot.json'));
const DUEL=require('../lib/duel.js');const students=()=>DUEL.students(W,snap,opt);const mk=id=>DUEL.party(W,snap,id,opt);
(async()=>{let S=students();if(opt.only){const L=opt.only.split(',');S=S.filter(s=>L.some(n=>s.name.includes(n)))}{/* 11-15 망령: 미완성 덱은 기본으로 뺀다 — 아르프 · 제페토 · 렌야(카라스바) · 아마노(13:16). --skip 으로 더 빼고, --all 이면 기본 목록 없이 */const DEF=opt.all?[]:DUEL.UNFINISHED;const L=DEF.concat(opt.skip?opt.skip.split(','):[]).filter(Boolean);if(L.length)S=S.filter(s=>!L.some(n=>s.name.includes(n)))}   /* 11-15 망령: 미완성 학생 빼기 --skip 아르프,제페토 */
 const N=+opt.n||2,seed0=+opt.seed||1;const res={};for(const s of S)res[s.name]={w:0,l:0,d:0,g:0};const pairs=[];const asked={};let turns=0,games=0;const t0=Date.now();
 const sideAI={left:opt.polL||opt.ai||'old',right:opt.polR||opt.ai||'old'};const sideW={left:0,right:0,draw:0};const used={order:0,command:0,pot:0};
 let PI=-1;const SH=opt.shard?opt.shard.split('/').map(Number):null; /* 12-15 --shard k/n : 짝을 n 줄로 나눠 그중 k 번째(0부터)만 — 두 줄로 나눠 돌리고 --out 을 합친다 */
 for(let i=0;i<S.length;i++)for(let j=0;j<S.length;j++){if(i===j)continue;if(!opt.both&&j<i&&!(opt.polL||opt.polR))continue;PI++;if(SH&&PI%SH[1]!==SH[0])continue;let w=0,l=0,d=0;
  for(let k=0;k<N;k++){const a=mk(S[i].id),b=mk(S[j].id);b.trainer.id=b.trainer.id===a.trainer.id?b.trainer.id+'_r':b.trainer.id;
   const wantLog=opt.log&&k===0&&opt.log.split(':').every((n,x)=>(x?S[j]:S[i]).name.includes(n));
   let r;try{r=await BT.runBattle(W,{left:a,right:b,seed:seed0+k*7919+i*131+j*17,format:2,log:!!wantLog||!!opt.stats,ai:sideAI,maxTurns:+opt.maxT||30})}catch(e){console.error('ERR',S[i].name,S[j].name,e.message.slice(0,200));continue}
   games++;turns+=r.turns;sideW[r.winner]++;if(r.winner==='left'){w++;res[S[i].name].w++;res[S[j].name].l++}else if(r.winner==='right'){l++;res[S[j].name].w++;res[S[i].name].l++}else{d++;res[S[i].name].d++;res[S[j].name].d++}res[S[i].name].g++;res[S[j].name].g++;
   for(const sd of ['left','right'])for(const t of Object.values(r.trainers[sd])){used.order+=t.used.order;used.command+=t.used.command}
   for(const q in r.asked||{})asked[q]=(asked[q]||0)+r.asked[q];
   if(opt.stats)for(const ln of r.log){const m=ln.match(/^【(포텐셜|고유|전용|계기|준비)】/);if(m)used.pot++;if(/기술 방어 성공/.test(ln))used.prot=(used.prot||0)+1;if(/기술 방어 실패/.test(ln))used.protF=(used.protF||0)+1;if(/✗ 기술 방어/.test(ln))used.blk=(used.blk||0)+1}
   if(wantLog)fs.writeFileSync(path.join(SIM,'records','pvp_log_'+S[i].name+'_'+S[j].name+'.txt'),r.log.join('\n'))}
  pairs.push([S[i].name,S[j].name,w,l,d])}
 const rows=Object.entries(res).map(([n,r])=>({n,rate:r.g?r.w/r.g:0,...r})).sort((a,b)=>b.rate-a.rate);
 console.log(`학생 ${S.length}명 · ${games}판 · 평균 ${(turns/Math.max(1,games)).toFixed(1)}턴 · ${((Date.now()-t0)/1000).toFixed(0)}초 · 왼 ${sideW.left} 오 ${sideW.right} 무 ${sideW.draw} · 4식 ${used.order} 6령 ${used.command}${opt.stats?' 포텐셜 줄 '+used.pot+' 방어 성공 '+(used.prot||0)+' 실패 '+(used.protF||0)+' 막은 공격 '+(used.blk||0):''}`);
 if(!opt.quiet)for(const r of rows)console.log(`${(r.rate*100).toFixed(0).padStart(3)}%  ${r.w}-${r.l}-${r.d}  ${r.n}`);
 if(opt.out)fs.writeFileSync(path.resolve(opt.out),JSON.stringify({at:new Date().toISOString(),n:N,games,sideW,rows,pairs,asked},null,1));
 if(opt.asked){const L=Object.entries(asked).sort((a,b)=>b[1]-a[1]).slice(0,+opt.asked||30);for(const [q,c] of L)console.log(c,q)}
})().catch(e=>{console.error(e);process.exit(1)});

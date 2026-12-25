// Arayüz biçemi. Fikir: emaye sokak tabelası (HUD), badanalı duvar + mavi doğrama pano (paneller), yön tabelası (menü).
// Bütün seçiciler .tdu altında; kapsayıcılar dokunuşu geçirir, yalnız düğmeler yakalar.
const brushBg = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='260'%3E%3Cg fill='none' stroke='%23ffffff' stroke-width='22' stroke-linecap='round' opacity='.8'%3E%3Cpath d='M-20 30C70 18 190 44 340 24M-20 118c100 14 210-16 360 4M-20 206c120-16 230 12 360-6'/%3E%3C/g%3E%3C/svg%3E\")";
const grain = 'repeating-linear-gradient(178.5deg,transparent 0 7px,rgba(8,28,40,.10) 7px 8px,transparent 8px 13px,rgba(255,255,255,.07) 13px 14px)';

export const CSS = `
html,body{overscroll-behavior:none}
body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
canvas{touch-action:none}
.tdu{--badana:#eff5f7;--badana2:#e2ecf0;--ink:#14303f;--soluk:#4c6673;--lacivert:#11374e;--deniz:#1f6491;--deniz2:#174f74;--su:#8cc6dc;--kiremit:#b4472b;--kiremit2:#8b3520;--zeytin:#62702c;--zeytin2:#495420;--saman:#e9b949;--cizgi:#b9cdd6;
--t:max(8px,env(safe-area-inset-top));--r:max(8px,env(safe-area-inset-right));--b:max(6px,env(safe-area-inset-bottom));--l:max(8px,env(safe-area-inset-left));
--tabela:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua","URW Palladio L",Georgia,"Noto Serif",serif;--govde:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Helvetica Neue",sans-serif;
position:absolute;inset:0;overflow:hidden;pointer-events:none;font:400 16px/1.4 var(--govde);color:var(--ink);-webkit-text-size-adjust:100%;font-variant-numeric:tabular-nums}
.tdu *,.tdu *::before,.tdu *::after{box-sizing:border-box}
.tdu [hidden]{display:none!important}
.tdu button,.tdu input,.tdu a{font:inherit;color:inherit;pointer-events:auto}
.tdu button{appearance:none;-webkit-appearance:none;border:0;background:none;margin:0;padding:0;cursor:pointer;touch-action:manipulation;text-align:inherit}
.tdu h2,.tdu h3,.tdu p,.tdu ul,.tdu dl,.tdu dd{margin:0;padding:0}.tdu ul{list-style:none}
.tdu .ic{display:block;flex:none}
.tdu :focus{outline:none}.tdu :focus-visible{outline:3px solid var(--saman);outline-offset:2px}
.tdu .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

/* ---- emaye plaka ---- */
.tdu .plate{position:relative;background:rgba(17,55,78,.9);color:#fff;border-radius:10px;box-shadow:0 2px 0 rgba(6,24,34,.55)}
.tdu .plate::after{content:"";position:absolute;inset:3px;border:1px solid rgba(255,255,255,.5);border-radius:7px;pointer-events:none}

/* ---- oyun içi ---- */
.tdu .hud{position:absolute;inset:0}
.tdu .sheet:focus{outline:none}
.tdu .top{position:absolute;top:var(--t);left:var(--l);right:var(--r);display:flex;flex-wrap:wrap;gap:6px;align-items:stretch}
.tdu .clock{order:1;flex:1 1 0;min-width:0;max-width:210px;display:flex;align-items:center;gap:6px;height:48px;padding:0 10px 0 7px;white-space:nowrap}
.tdu .clock>span:nth-child(2){min-width:0;flex:1}.tdu .clock .ln{display:flex;align-items:baseline;gap:9px}
.tdu .clock b{display:block;font:700 21px/1 var(--tabela)}
.tdu .clock small{display:block;font-size:13px;line-height:1.35;margin-top:1px;overflow:hidden;text-overflow:ellipsis}
.tdu .clock .temp{font:600 15px/1 var(--tabela);margin-left:auto}
.tdu .money{order:2;margin-left:auto;display:flex;align-items:center;gap:5px;height:48px;padding:0 10px 0 7px;font:700 18px/1 var(--tabela)}
.tdu .topbtns{order:3;display:flex;gap:6px}
.tdu .topbtns button{width:48px;height:48px;display:grid;place-items:center}
.tdu .brk{order:4;flex-basis:100%;height:0}
.tdu .needs{order:5;display:flex;align-items:center;padding:0 5px;height:46px}
.tdu .need{position:relative;width:36px;height:36px;display:grid;place-items:center;border-radius:50%}
.tdu .need svg.ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.tdu .need .ring circle{fill:none;stroke-width:3.4}.tdu .need .ring .bg{stroke:rgba(255,255,255,.2)}
.tdu .need .ring .fg{stroke:#a9cf6d;stroke-linecap:round;transition:stroke-dashoffset .3s linear}
.tdu .need.mid .fg{stroke:var(--saman)}.tdu .need.low .fg{stroke:#ff8a63}
.tdu .need.low{background:rgba(180,71,43,.75)}
.tdu .need.crit{animation:tdu-nabiz 1.1s ease-in-out infinite}
@keyframes tdu-nabiz{50%{transform:scale(1.14);background:#d2512f}}
.tdu .fore{order:6;margin-left:auto;display:flex;height:46px;padding:0 8px;align-items:center;gap:7px}
.tdu .fore span{display:grid;justify-items:center;font-size:12px;line-height:1.05;gap:1px;min-width:25px}
.tdu .under{position:absolute;top:calc(var(--t) + 113px);left:var(--l);right:var(--r);display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.tdu .badges{display:flex;flex-wrap:wrap;gap:6px}
.tdu .badge{display:flex;align-items:center;gap:6px;min-height:30px;padding:3px 10px 3px 6px;border-radius:7px;background:rgba(139,53,32,.93);color:#fff;font-size:14px;font-weight:600;box-shadow:0 2px 0 rgba(6,24,34,.5)}
.tdu .badge i{display:flex;gap:2px}.tdu .badge i::before,.tdu .badge i::after,.tdu .badge i b{content:"";width:5px;height:11px;border-radius:1px;background:rgba(255,255,255,.28)}
.tdu .badge.l1 i::before,.tdu .badge.l2 i::before,.tdu .badge.l3 i::before,.tdu .badge.l2 i b,.tdu .badge.l3 i b,.tdu .badge.l3 i::after{background:#fff}
.tdu .job{display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 14px 4px 9px;font-size:14px;line-height:1.2;max-width:min(330px,82vw)}
.tdu .needbox{padding:12px 16px;display:grid;grid-template-columns:auto 96px 28px;gap:6px 10px;align-items:center;font-size:14px}
.tdu .needbox .bar{height:8px;background:rgba(255,255,255,.2);border-radius:4px;overflow:hidden}.tdu .needbox .bar i{display:block;height:100%;background:#a9cf6d}
.tdu .needbox .mid i{background:var(--saman)}.tdu .needbox .low i{background:#ff8a63}.tdu .needbox span:nth-child(3n){text-align:right}
.tdu .toasts{display:flex;flex-direction:column;align-items:flex-start;gap:5px;max-width:min(340px,86vw)}
.tdu .toast{display:flex;align-items:center;gap:8px;min-height:34px;padding:5px 12px 5px 8px;border-radius:8px;background:rgba(17,55,78,.92);color:#fff;font-size:15px;line-height:1.25;box-shadow:0 2px 0 rgba(6,24,34,.5);animation:tdu-gir .18s ease-out}
.tdu .toast.bad{background:rgba(150,56,32,.95)}.tdu .toast.good{background:rgba(73,84,32,.95)}
.tdu.paneled .toasts{position:fixed;z-index:8;top:calc(var(--t) + 8px);left:50%;transform:translateX(-50%);align-items:center;margin:0;pointer-events:none}
.tdu .eat{background:var(--zeytin,#5f6b2c);pointer-events:auto}.tdu .eat.low{background:#8f3a22;animation:tdu-aci 1.4s ease-in-out infinite}.tdu .eat kbd{display:none}.tdu:not(.touch) .eat kbd{display:inline-block;margin-left:2px}
@keyframes tdu-aci{50%{box-shadow:0 0 0 5px rgba(224,96,60,.35)}}
.tdu .cookbar{flex:none;width:92px;height:12px;border-radius:7px;background:#cfdde2;overflow:hidden}.tdu .cookbar i{display:block;height:100%;width:100%;background:#b4472b;transform-origin:0 50%;animation:tdu-pis linear both}
@keyframes tdu-pis{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.tdu .banner.dish{flex-wrap:wrap;gap:8px 12px}.tdu .banner.dish .btns{margin-left:auto}
.tdu .toast em{font-style:normal;font-weight:700;opacity:.9}
.tdu .toast.out{opacity:0;transition:opacity .25s}
@keyframes tdu-gir{from{opacity:0;transform:translateX(-10px)}}
.tdu .saved{position:absolute;right:var(--r);top:calc(var(--t) + 113px);display:flex;align-items:center;gap:7px;height:34px;padding:0 12px 0 8px;font-size:14px;opacity:0;transition:opacity .25s;border-radius:8px}
.tdu .saved.on{opacity:1}

.tdu .belt{position:absolute;left:50%;transform:translateX(-50%);bottom:var(--b);display:flex;height:54px;padding:0;border-radius:10px;--cell:min(calc((100vw - 8px)/8),52px)}
.tdu .belt::before{content:"";position:absolute;left:0;right:0;top:6px;bottom:0;border-radius:10px;background:rgba(17,55,78,.9);box-shadow:0 2px 0 rgba(6,24,34,.55)}
.tdu .belt::after{content:"";position:absolute;left:3px;right:3px;top:9px;bottom:3px;border:1px solid rgba(255,255,255,.45);border-radius:7px;pointer-events:none}
.tdu .belt button{position:relative;width:var(--cell);height:54px;display:grid;place-items:center;padding-top:5px;z-index:1}
.tdu .belt .ic{width:29px!important;height:29px!important;transition:transform .14s}
.tdu .belt button[aria-pressed=true]{z-index:2}
.tdu .belt button[aria-pressed=true]::before{content:"";position:absolute;inset:-7px 0 2px;background:var(--badana);border-radius:10px;border:2.5px solid var(--deniz);box-shadow:0 2px 0 rgba(6,24,34,.5)}
.tdu .belt button[aria-pressed=true] .ic{transform:translateY(-5px) scale(1.24);position:relative}
.tdu .belt .wear{position:absolute;left:10px;right:10px;bottom:6px;height:3px;border-radius:2px;background:rgba(255,255,255,.28);overflow:hidden}
.tdu .belt .wear i{display:block;height:100%;background:#a9cf6d}.tdu .belt .wear.mid i{background:var(--saman)}.tdu .belt .wear.low i{background:#ff7a50}.tdu .belt .wear.su i{background:#6cc3ea}
.tdu .belt button[aria-pressed=true] .wear{background:#c4d4db;bottom:8px}.tdu .belt button[aria-pressed=true] .wear i{background:var(--zeytin)}.tdu .belt button[aria-pressed=true] .wear.mid i{background:#c98a12}.tdu .belt button[aria-pressed=true] .wear.low i{background:var(--kiremit)}.tdu .belt button[aria-pressed=true] .wear.su i{background:var(--deniz)}
.tdu .belt kbd{display:none}
.tdu .toolname{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--b) + 68px);padding:4px 14px;font:700 16px/1.3 var(--tabela);opacity:0;transition:opacity .2s;white-space:nowrap;border-radius:8px}
.tdu .toolname.on{opacity:1}.tdu .hud.hasseeds .toolname{bottom:calc(var(--b) + 124px)}
.tdu .seeds{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--b) + 66px);display:flex;max-width:calc(100vw - 12px);padding:3px 5px;overflow-x:auto;overscroll-behavior:contain;touch-action:pan-x;scrollbar-width:none;pointer-events:auto}
.tdu .seeds::-webkit-scrollbar{display:none}.tdu .seeds::after{display:none}
.tdu .seeds button{position:relative;flex:none;width:46px;height:46px;display:grid;place-items:center;border-radius:8px}
.tdu .seeds button[aria-pressed=true]{background:var(--badana);box-shadow:inset 0 0 0 2.5px var(--deniz)}
.tdu .seeds .off .ic{opacity:.45}.tdu .seeds p{align-self:center;padding:6px 10px;font-size:14px;line-height:1.25;max-width:250px}
.tdu .seeds span{position:absolute;right:1px;bottom:0;min-width:18px;padding:0 4px;border-radius:5px;background:var(--lacivert);color:#fff;font-size:12px;line-height:17px;font-weight:700;text-align:center;box-shadow:0 0 0 1px rgba(255,255,255,.55)}

.tdu .prompt{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--b) + 80px);display:flex;align-items:center;gap:10px;min-height:42px;padding:6px 16px 6px 9px;font-size:16px;font-weight:600;max-width:min(420px,72vw);line-height:1.2}
.tdu .hud.hasseeds .prompt{bottom:calc(var(--b) + 136px)}
.tdu .prompt.bad{background:rgba(139,53,32,.93)}
.tdu .prompt .pic{position:relative;width:34px;height:34px;display:grid;place-items:center;flex:none}
.tdu .prompt kbd{font:700 13px/1 var(--govde);background:var(--badana);color:var(--ink);border-radius:5px;padding:6px 8px;box-shadow:0 2px 0 rgba(6,24,34,.6)}
.tdu svg.prog{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg);pointer-events:none}
.tdu .prog circle{fill:none;stroke-width:3;stroke:transparent}.tdu .prog .fg{stroke:var(--saman);stroke-linecap:round}

.tdu .fish{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--b) + 134px);width:236px;padding:12px 16px 12px;text-align:center}
.tdu .fish .say{font:700 19px/1.2 var(--tabela)}
.tdu .fish svg.gauge{display:block;width:100%;height:auto;margin:0 0 4px}
.tdu .fish .linebar{position:relative;height:8px;margin:14px 6px 6px;border-radius:4px;background:rgba(255,255,255,.22)}
.tdu .fish .linebar i{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:var(--su)}
.tdu .fish .linebar span{position:absolute;top:-12px;margin-left:-15px}
.tdu .fish.slim{width:auto;display:flex;align-items:center;gap:10px;padding:8px 18px 8px 12px;white-space:nowrap}
.tdu .fish.slim .gauge,.tdu .fish.slim .linebar{display:none}.tdu .fish:not(.slim) .bob{display:none}
.tdu .fish.strike{background:var(--kiremit)}.tdu .fish.strike .say{font-size:26px}
.tdu .fish.danger{background:rgba(139,53,32,.95)}

/* ---- dokunmatik ---- */
.tdu .touchpad{display:none}
.tdu.touch .touchpad{display:block}
.tdu .stick{position:absolute;width:116px;height:116px;margin:-58px 0 0 -58px;border-radius:50%;background:rgba(17,55,78,.26);box-shadow:inset 0 0 0 2px rgba(255,255,255,.5),0 0 0 1px rgba(17,55,78,.3);left:calc(var(--l) + 72px);top:calc(100% - var(--b) - 140px);opacity:.75}
.tdu .stick::after{content:"";position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px;border-radius:50%;background:rgba(243,248,249,.88);box-shadow:0 2px 0 rgba(6,24,34,.45);transform:translate(var(--kx,0),var(--ky,0))}
.tdu .stick.on{opacity:1;background:rgba(17,55,78,.4)}.tdu .stick.run{box-shadow:inset 0 0 0 4px var(--saman)}
.tdu .actb{position:absolute;right:calc(var(--r) + 8px);bottom:calc(var(--b) + 74px);width:86px;height:86px;border-radius:50%;background:rgba(243,248,249,.9);display:grid;place-items:center;box-shadow:inset 0 0 0 3px var(--deniz),0 3px 0 rgba(6,24,34,.5);touch-action:none!important}
.tdu .actb .ic{width:46px!important;height:46px!important}
.tdu .actb.ready{box-shadow:inset 0 0 0 3px var(--deniz),0 0 0 4px var(--saman),0 6px 0 rgba(6,24,34,.5)}
.tdu .actb:active,.tdu .actb.down,.tdu .intb:active{transform:translateY(2px) scale(.96)}
.tdu .actb .prog{inset:5px;width:76px;height:76px}.tdu .actb .prog .fg{stroke:var(--kiremit);stroke-width:3.6}
.tdu .intb{position:absolute;right:calc(var(--r) + 106px);bottom:calc(var(--b) + 78px);width:62px;height:62px;border-radius:50%;background:rgba(17,55,78,.92);display:grid;place-items:center;box-shadow:inset 0 0 0 2px rgba(255,255,255,.6),0 0 0 4px var(--saman),0 6px 0 rgba(6,24,34,.45);touch-action:none!important}
.tdu .intb .ic{width:36px!important;height:36px!important}
.tdu .hud.hasseeds .actb{bottom:calc(var(--b) + 128px)}.tdu .hud.hasseeds .intb{bottom:calc(var(--b) + 132px)}
.tdu.touch .prompt{left:auto;transform:none;right:calc(var(--r) + 4px);bottom:calc(var(--b) + 176px);font-size:15px;min-height:38px;padding:5px 14px;max-width:64vw}
.tdu.touch .hud.hasseeds .prompt{bottom:calc(var(--b) + 230px)}
.tdu.touch .prompt .pic,.tdu.touch .prompt kbd{display:none}
.tdu.touch .fish{bottom:calc(var(--b) + 232px)}

/* ---- pano (paneller) ---- */
.tdu .wrap{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:center;background:rgba(9,32,46,.42);pointer-events:auto;animation:tdu-sis .16s}
@keyframes tdu-sis{from{opacity:0}}
.tdu .sheet{position:relative;display:flex;flex-direction:column;width:100%;max-height:calc(100% - var(--t) - 24px);height:86%;background:var(--badana) ${brushBg};border-radius:14px 14px 0 0;box-shadow:0 0 0 2px var(--lacivert),0 -6px 30px rgba(6,24,34,.35);overflow:hidden;animation:tdu-kalk .2s cubic-bezier(.2,.8,.3,1)}
.tdu .sheet.auto{height:auto}
@keyframes tdu-kalk{from{transform:translateY(26px);opacity:.3}}
.tdu .head{position:relative;flex:none;display:flex;align-items:center;gap:2px;min-height:58px;padding:5px 7px 5px 18px;background:${grain},var(--deniz);color:#fff}
.tdu .head::after{content:"";position:absolute;inset:4px;border:1px solid rgba(255,255,255,.55);border-radius:9px 9px 3px 3px;pointer-events:none}
.tdu .head h2{flex:1;min-width:0;font:700 23px/1.1 var(--tabela);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:3px 0}
.tdu .head button{position:relative;z-index:1;flex:none;min-width:46px;height:46px;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:8px}
.tdu .head button span{display:none}
.tdu .head button[aria-current=true]{background:var(--badana);color:var(--ink)}
.tdu .bar{flex:none;padding:10px 14px 0}
.tdu .scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;padding:14px 14px calc(var(--b) + 16px);pointer-events:auto;scrollbar-width:thin;scrollbar-color:var(--cizgi) transparent}
.tdu .foot{flex:none;padding:12px 14px calc(var(--b) + 10px);background:#fff;box-shadow:0 -1px 0 var(--cizgi)}
.tdu .split{flex:1;min-height:0;display:flex;flex-direction:column}
.tdu h3{font:700 19px/1.2 var(--tabela);margin:22px 0 8px!important}.tdu .scroll>h3:first-child,.tdu .col:first-child>h3:first-child{margin-top:0!important}
.tdu .note{color:var(--soluk);font-size:15px;line-height:1.45}
.tdu .warnline{color:var(--kiremit2);font-weight:600;font-size:15px}
.tdu .banner{display:flex;gap:10px;align-items:center;margin-bottom:12px;padding:9px 12px;border-radius:8px;background:#f6e3b4;color:#4a3507;font-size:15px;line-height:1.3}

.tdu .btn{min-height:46px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:6px 18px;border-radius:9px;background:var(--deniz);color:#fff;font-weight:600;font-size:16px;line-height:1.15;box-shadow:0 3px 0 var(--lacivert);text-align:center;transition:transform .07s,box-shadow .07s}
.tdu .btn:active{transform:translateY(2px);box-shadow:0 1px 0 var(--lacivert)}
.tdu .btn.tile{background:var(--kiremit);box-shadow:0 3px 0 var(--kiremit2)}.tdu .btn.olive{background:var(--zeytin);box-shadow:0 3px 0 var(--zeytin2)}
.tdu .btn.plain{background:#fff;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--cizgi),0 2px 0 var(--cizgi)}
.tdu .btn.wide{width:100%}.tdu .btn.small{padding:6px 13px;font-size:15px}
.tdu .btn[aria-disabled=true]{background:#cddbe1;color:#47606c;box-shadow:none;cursor:default;transform:none}
.tdu .seg{display:flex;border-radius:10px;background:var(--badana2);padding:3px;gap:3px;box-shadow:inset 0 0 0 1px var(--cizgi)}
.tdu .seg button{flex:1 1 0;min-width:0;min-height:44px;padding:4px 6px;border-radius:7px;text-align:center;font-weight:600;font-size:15px;line-height:1.15;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.tdu .seg button[aria-checked=true],.tdu .seg button[aria-selected=true]{background:var(--deniz);color:#fff}
.tdu .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(82px,1fr));gap:8px}
.tdu .tilebtn{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px;min-height:100px;padding:15px 4px 7px;border-radius:9px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--cizgi);font-size:13px;line-height:1.15;text-align:center}
.tdu .tilebtn[aria-pressed=true]{box-shadow:inset 0 0 0 3px var(--deniz);background:#e6f1f6}
.tdu .tilebtn .q{position:absolute;right:4px;top:4px;min-width:20px;padding:1px 5px;border-radius:6px;background:var(--lacivert);color:#fff;font-size:12px;font-weight:700}
.tdu .tilebtn .p{display:flex;align-items:center;gap:3px;font-weight:700;font-size:14px;margin-top:auto}
.tdu .tilebtn.dim .ic{opacity:.45}
.tdu .up{color:var(--zeytin2)}.tdu .down{color:var(--kiremit)}
.tdu .detail{display:flex;gap:12px;align-items:center}.tdu .detail .tx{min-width:0;flex:1}
.tdu .detail b{font:700 18px/1.2 var(--tabela);display:block}.tdu .detail p{font-size:14px;line-height:1.35;color:var(--soluk)}
.tdu .buyrow{display:flex;gap:8px;align-items:center;margin-top:10px}.tdu .buyrow .btn:last-child{flex:1;padding:6px 10px}
.tdu .stepper{display:flex;align-items:center;border-radius:9px;background:var(--badana2);box-shadow:inset 0 0 0 1px var(--cizgi)}
.tdu .stepper button{width:44px;height:46px;display:grid;place-items:center}.tdu .stepper output{min-width:46px;text-align:center;font-weight:700}
.tdu .fx{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:4px}.tdu .fx span{display:flex;align-items:center;gap:3px;font-size:14px;font-weight:600}
.tdu .rows>li,.tdu .row{display:flex;align-items:center;gap:12px;padding:10px 0;min-height:52px;border-bottom:1px solid var(--cizgi)}
.tdu .rows>li:last-child,.tdu .row:last-child{border-bottom:0}.tdu .grow{flex:1;min-width:0}
.tdu .rows b,.tdu .row b{font-weight:600}.tdu .rows small,.tdu .row small{display:block;font-size:14px;color:var(--soluk);line-height:1.35}
.tdu .ing{display:flex;flex-wrap:wrap;gap:3px 10px;margin-top:3px;font-size:14px}.tdu .ing span{display:flex;align-items:center;gap:3px}.tdu .ing .no{color:var(--kiremit);font-weight:700}
.tdu .cols{display:grid;gap:0 34px}
.tdu .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:4px 14px}
.tdu .stats div{display:flex;flex-direction:column;padding:6px 0}.tdu .stats b{font:700 21px/1.15 var(--tabela)}.tdu .stats span{font-size:14px;color:var(--soluk)}
.tdu .stackbtns{display:grid;gap:11px}
.tdu .btns{display:flex;flex-wrap:wrap;gap:9px;align-items:center}
.tdu input[type=range]{appearance:none;-webkit-appearance:none;width:100%;height:44px;margin:0;background:transparent;cursor:pointer;touch-action:pan-y;--p:50%}
.tdu input[type=range]::-webkit-slider-runnable-track{height:8px;border-radius:4px;background:linear-gradient(90deg,var(--deniz) var(--p),#c4d6de var(--p))}
.tdu input[type=range]::-moz-range-track{height:8px;border-radius:4px;background:linear-gradient(90deg,var(--deniz) var(--p),#c4d6de var(--p))}
.tdu input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;margin-top:-9px;border-radius:50%;background:#fff;border:3px solid var(--deniz);box-shadow:0 2px 0 rgba(17,55,78,.4)}
.tdu input[type=range]::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#fff;border:3px solid var(--deniz)}
.tdu textarea{width:100%;padding:10px 12px;border:0;border-radius:9px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--cizgi);font:500 16px/1.35 ui-monospace,Menlo,Consolas,monospace;word-break:break-all;resize:vertical;-webkit-user-select:text;user-select:text;touch-action:manipulation}
.tdu .rows>li.slot{align-items:flex-start}.tdu .slot .num{flex:none;width:30px;height:30px;border-radius:50%;background:var(--deniz);color:#fff;font:700 17px/30px var(--tabela);text-align:center}.tdu .slot.empty{color:var(--soluk);align-items:center}.tdu .slot.empty .num{background:var(--cizgi);color:var(--ink)}.tdu .slot .btns{margin-top:9px}.tdu .slot .btn{min-height:44px}
.tdu .fps{position:absolute;right:var(--r);top:calc(var(--t) + 170px);display:flex;flex-direction:column;align-items:flex-end;padding:5px 10px 6px;border-radius:8px;background:rgba(10,28,38,.62);color:#fff;font:500 12px/1.35 var(--govde);font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none}.tdu .fps b{font-weight:700;font-size:13.5px}.tdu .fps[hidden]{display:none}
@media(min-aspect-ratio:1/1){.tdu .fps{top:calc(var(--t) + 104px)}}
.tdu input[type=text]{width:100%;height:48px;padding:0 14px;border:0;border-radius:9px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--cizgi);font:600 18px var(--tabela);-webkit-user-select:text;user-select:text;touch-action:manipulation}
.tdu .field{margin:0 0 18px}.tdu .field>.lab{display:block;font-weight:600;margin-bottom:6px}.tdu .field .note{margin-top:5px;font-size:14px}
.tdu .slide{display:grid;grid-template-columns:minmax(118px,38%) 1fr 74px;align-items:center;gap:2px 12px}
.tdu .slide>span:first-child{display:flex;gap:8px;align-items:center;font-size:15px;line-height:1.2}.tdu .slide output{font-weight:600;font-size:14px;text-align:right}
.tdu .switch{position:relative;flex:none;width:56px;height:44px}
.tdu .switch::before{content:"";position:absolute;left:0;right:0;top:7px;height:30px;border-radius:15px;background:#b5c9d2;transition:background .14s}
.tdu .switch::after{content:"";position:absolute;left:3px;top:10px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(6,24,34,.4);transition:transform .14s}
.tdu .switch[aria-checked=true]::before{background:var(--zeytin)}.tdu .switch[aria-checked=true]::after{transform:translateX(26px)}
.tdu .pips{display:inline-flex;gap:2px;align-items:center}.tdu .pips i{width:12px;height:7px;border-radius:2px;background:#cbdbe2}.tdu .pips i.on{background:var(--kiremit)}
.tdu .mini{height:7px;border-radius:4px;background:#d3e0e6;overflow:hidden}.tdu .mini i{display:block;height:100%;background:var(--zeytin)}.tdu .mini.mid i{background:#d59a1c}.tdu .mini.low i{background:var(--kiremit)}

/* hayvanlar */
.tdu .pen{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 10px;margin-bottom:6px}.tdu .pen.four{grid-template-columns:1fr 1fr}.tdu .pen .btn{padding:6px 7px;gap:6px}
.tdu .pen>div{display:grid;gap:7px;align-content:start}.tdu .pen .lab{display:flex;justify-content:space-between;font-size:14px;font-weight:600}
.tdu .beast{display:grid;grid-template-columns:44px 1fr auto;gap:3px 12px;padding:12px 0;border-bottom:1px solid var(--cizgi);align-items:center}.tdu .beast:last-child{border:0}
.tdu .beast b{font:700 17px/1.2 var(--tabela)}.tdu .beast small{display:block;font-size:14px;color:var(--soluk)}
.tdu .beast .tags{grid-column:2/-1;order:1}
.tdu .beast .meters{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;grid-column:1/-1;order:2}.tdu .beast .meters span{font-size:13px;color:var(--soluk);display:block;margin-bottom:3px}
.tdu .tag{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:6px;background:var(--badana2);font-size:13px;font-weight:600;margin:3px 5px 0 0;color:var(--ink)}.tdu .tag.bad{background:var(--kiremit);color:#fff}.tdu .tag.good{background:var(--zeytin);color:#fff}
/* takvim */
.tdu .cal{width:100%;border-collapse:collapse;font-size:15px}.tdu .cal th{font-weight:600;padding:4px 2px;font-size:13px}.tdu .cal td{padding:4px 3px;border-top:1px solid var(--cizgi)}
.tdu .cal .nm{display:flex;align-items:center;gap:8px;min-height:34px;line-height:1.15}.tdu .cal .nm small{display:block;color:var(--soluk);font-size:13px}
.tdu .cal .s{width:15%;padding:5px 3px;text-align:center}.tdu .cal .s i{display:block;height:20px;border-radius:5px;box-shadow:inset 0 0 0 1px var(--cizgi)}.tdu .cal .s i.on{background:var(--zeytin);box-shadow:none}
.tdu .cal .now{background:rgba(233,185,73,.24)}.tdu .cal th .ic{margin:0 auto 2px}
.tdu .days{display:flex;gap:4px;margin:8px 0 4px}.tdu .days i{flex:1;height:14px;border-radius:4px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--cizgi)}.tdu .days i.past{background:var(--su);box-shadow:none}.tdu .days i.now{background:var(--deniz);box-shadow:0 0 0 3px var(--saman)}
.tdu .fc{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center}.tdu .fc>div{padding:10px 4px;border-radius:9px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--cizgi);display:grid;justify-items:center;gap:3px;font-size:14px;align-content:start}.tdu .fc b{font:700 18px/1.1 var(--tabela)}
/* defter */
.tdu .checks li{display:flex;gap:10px;align-items:center;min-height:40px;padding:3px 0;line-height:1.3}.tdu .checks .box{width:26px;height:26px;flex:none;border-radius:6px;box-shadow:inset 0 0 0 2px var(--cizgi);background:#fff;display:grid;place-items:center;color:#fff}.tdu .checks .ok .box{background:var(--zeytin);box-shadow:none}.tdu .checks .ok{color:var(--soluk)}
.tdu .keys{display:grid;grid-template-columns:auto 1fr;gap:7px 16px;font-size:15px;align-items:baseline}.tdu .keys dt{font-weight:600}
.tdu .prose p{max-width:62ch;margin-bottom:12px}.tdu .prose b{display:block;font-weight:700}

/* yeni oyun */
.tdu .levels{display:grid;gap:9px}
.tdu .level{display:grid;grid-template-columns:52px 1fr;gap:2px 12px;padding:11px 12px;border-radius:10px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--cizgi);text-align:left;align-items:center}
.tdu .level[aria-checked=true]{box-shadow:inset 0 0 0 3px var(--deniz);background:#e6f1f6}
.tdu .level>svg{width:50px;height:50px;grid-row:1/3}.tdu .level b{font:700 20px/1.15 var(--tabela)}.tdu .level p{font-size:14px;line-height:1.3;color:var(--soluk);align-self:start}
.tdu .level .hs{grid-column:1/-1;display:flex;justify-content:space-between;gap:6px;margin-top:6px}.tdu .level .hs>span{position:relative;flex:1 1 0;display:flex;flex-direction:column;gap:3px;align-items:center}.tdu .level .hs small{font-size:12px;line-height:1.2;color:var(--ink)}
.tdu .faces{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-width:360px}.tdu .faces button{display:grid;place-items:center;height:76px;border-radius:10px;background:#d6e8ef;box-shadow:inset 0 0 0 1.5px var(--cizgi)}.tdu .faces button[aria-checked=true]{box-shadow:inset 0 0 0 3px var(--deniz);background:#fff}
.tdu .custom{margin-top:14px;border-radius:10px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--cizgi);padding:2px 14px}
.tdu .fold{width:100%;min-height:52px;display:flex;align-items:center;gap:10px;font-weight:600}.tdu .fold .ic{margin-left:auto;transition:transform .15s}.tdu .fold[aria-expanded=true] .ic{transform:rotate(90deg)}
.tdu .navrow{display:flex;gap:10px;align-items:center}.tdu .navrow .btn:last-child{flex:1}

/* ---- ana menü ---- */
.tdu .menu{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:calc(var(--t) + 58px) calc(var(--r) + 14px) calc(var(--b) + 14px) calc(var(--l) + 14px);background:linear-gradient(rgba(17,55,78,.30),transparent 38%)}
.tdu .menu .logo{display:block;width:min(100%,440px);height:auto;margin:0 auto;overflow:visible}
.tdu .menu .langs{position:absolute;top:calc(var(--t) + 4px);right:calc(var(--r) + 4px);display:flex;padding:3px}
.tdu .menu .langs button{min-width:46px;height:44px;text-align:center;border-radius:7px;font-weight:700}.tdu .menu .langs button[aria-checked=true]{background:var(--badana);color:var(--ink)}
.tdu .demo{position:absolute;top:calc(var(--t) + 4px);left:calc(var(--l) + 4px);height:50px;display:flex;align-items:center;padding:0 14px;font-size:14px}
.tdu .post{position:relative;display:flex;flex-direction:column;gap:7px;width:min(100%,330px);margin:0 auto;padding:12px 0 0}
.tdu .post::before{content:"";position:absolute;left:34px;width:17px;top:0;bottom:-60px;border-radius:5px 5px 0 0;background:repeating-linear-gradient(91deg,transparent 0 4px,rgba(40,20,8,.18) 4px 5px),linear-gradient(90deg,#8f8470,#75694f);box-shadow:0 0 0 1.5px var(--ink)}
.tdu .plank{position:relative;display:flex;flex-direction:column;justify-content:center;min-height:52px;padding:6px 40px 7px 24px;color:#fff;font:700 21px/1.1 var(--tabela);filter:drop-shadow(0 3px 0 rgba(8,28,40,.5));transition:transform .12s;transform-origin:42px 50%}
.tdu .plank::before,.tdu .plank::after{content:"";position:absolute;inset:0;z-index:-1;clip-path:polygon(0 3%,calc(100% - 25px) 0,100% 50%,calc(100% - 25px) 100%,1% 97%)}
.tdu .plank::before{background:var(--ink)}.tdu .plank::after{inset:2px 3px 2px 2px;background:${grain},var(--c,var(--deniz))}
.tdu .plank small{font:500 14px/1.25 var(--govde);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tdu .plank:nth-child(odd){transform:rotate(-.7deg)}.tdu .plank:nth-child(even){transform:rotate(.6deg)}
.tdu .plank.main{--c:var(--kiremit);min-height:58px;font-size:24px}
.tdu .plank:active{transform:scale(.98)}
.tdu .pair{display:grid;grid-template-columns:1fr 1fr;gap:7px}
@media(hover:hover){.tdu .plank:hover{transform:translateX(7px)}.tdu .btn:not([aria-disabled=true]):hover{filter:brightness(1.07)}}

.tdu .fade{position:absolute;inset:0;background:#0b2130;opacity:0;pointer-events:none;z-index:9}

/* ---- geniş ekran ve yatay telefon ---- */
@media (min-width:640px){
.tdu .clock{flex:none;padding-right:13px}.tdu .fore{order:2;margin-left:0;height:48px}.tdu .needs{order:3;height:48px}.tdu .money{order:5}.tdu .topbtns{order:6}.tdu .brk{display:none}
.tdu .under{top:calc(var(--t) + 56px);flex-direction:row;justify-content:space-between}.tdu .badges{max-width:46%}.tdu .toasts{align-items:flex-end;margin-left:auto}
.tdu .saved{top:auto;bottom:calc(var(--b) + 8px);right:calc(var(--r) + 8px)}
.tdu .wrap{align-items:center;padding:10px}
.tdu .sheet{border-radius:12px;width:min(100%,var(--w,740px));height:min(100%,660px);max-height:100%}.tdu .sheet.auto{height:auto}
.tdu .scroll{padding:18px 22px 22px}.tdu .bar{padding:14px 22px 0}.tdu .foot{padding:14px 22px}
.tdu .split{flex-direction:row}.tdu .split .foot{width:270px;box-shadow:-1px 0 0 var(--cizgi);display:flex;flex-direction:column;justify-content:flex-start;overflow-y:auto}.tdu .split .detail{flex-direction:column;align-items:flex-start}.tdu .split .detail .tx{flex:none;width:100%}
.tdu .split .buyrow{flex-wrap:wrap}.tdu .split .buyrow .btn:last-child{flex:1 0 100%}
.tdu .cols{grid-template-columns:1fr 1fr}.tdu .cols .col>h3:first-child{margin-top:0!important}
.tdu .levels{grid-template-columns:1fr 1fr}
.tdu .pen.four{grid-template-columns:repeat(4,1fr)}
.tdu .beast{grid-template-columns:44px minmax(150px,1fr) minmax(200px,1.2fr) auto}.tdu .beast b{align-self:end}.tdu .beast .tags{grid-column:2;grid-row:2}.tdu .beast .meters{grid-column:3;grid-row:1/3}.tdu .beast .acts{grid-column:4;grid-row:1/3}.tdu .beast>.ic{grid-row:1/3}
}
@media (min-width:900px) and (min-height:560px){
.tdu .levels{grid-template-columns:repeat(4,1fr)}.tdu .level{grid-template-columns:1fr;align-content:start;padding:14px}.tdu .level>svg{grid-row:auto}.tdu .level p{min-height:56px}.tdu .level .hs{flex-direction:column;gap:7px}.tdu .level .hs>span{flex-direction:row;gap:9px}.tdu .level .hs small{flex:1;font-size:14px}
.tdu .head button{padding:0 11px}.tdu .head button span{display:inline;font-weight:600;font-size:15px}
.tdu .need{width:40px;height:40px}.tdu .needs{height:52px;padding:0 7px;gap:2px}.tdu .clock,.tdu .fore,.tdu .money{height:52px}.tdu .topbtns button{width:52px;height:52px}
.tdu .top{gap:8px;padding:6px}.tdu .under{padding:6px 6px;top:calc(var(--t) + 62px)}
.tdu .belt{--cell:58px;height:62px;bottom:calc(var(--b) + 8px)}.tdu .belt button{height:62px}.tdu .belt .ic{width:33px!important;height:33px!important}
.tdu:not(.touch) .belt kbd{display:block;position:absolute;left:7px;top:9px;font:600 12px/1 var(--govde);color:rgba(255,255,255,.8);z-index:1}.tdu:not(.touch) .belt button[aria-pressed=true] kbd{color:var(--soluk);top:1px;left:8px}
.tdu .seeds{bottom:calc(var(--b) + 84px)}.tdu .prompt{bottom:calc(var(--b) + 96px)}.tdu .hud.hasseeds .prompt{bottom:calc(var(--b) + 152px)}.tdu .fish{bottom:calc(var(--b) + 152px)}.tdu .toolname{bottom:calc(var(--b) + 86px)}.tdu .hud.hasseeds .toolname{bottom:calc(var(--b) + 144px)}
.tdu .menu{justify-content:center;gap:34px;align-items:flex-start;padding:40px 40px 40px max(5vw,40px);background:linear-gradient(90deg,rgba(17,55,78,.34),transparent 46%)}
.tdu .menu .logo{width:min(40vw,520px);margin:0}.tdu .post{margin:0 0 0 14px;width:340px}.tdu .post::before{bottom:-400px}
.tdu .demo{top:auto;bottom:18px;left:auto;right:18px;height:38px}.tdu .menu .langs{top:18px;right:18px}
}
/* yatay telefon */
@media (min-width:640px) and (max-height:559px){
.tdu .belt{height:50px;--cell:44px}.tdu .belt button{height:50px}.tdu .belt .ic{width:26px!important;height:26px!important}
.tdu .seeds{bottom:calc(var(--b) + 60px);max-width:352px}.tdu .toolname{bottom:calc(var(--b) + 62px)}.tdu .hud.hasseeds .toolname{bottom:calc(var(--b) + 116px)}
.tdu .actb,.tdu .hud.hasseeds .actb{bottom:calc(var(--b) + 10px)}.tdu .intb,.tdu .hud.hasseeds .intb{bottom:calc(var(--b) + 8px)}
.tdu.touch .prompt,.tdu.touch .hud.hasseeds .prompt{bottom:calc(var(--b) + 110px);max-width:34vw}
.tdu.touch .fish,.tdu .fish{bottom:calc(var(--b) + 62px);width:210px;padding:8px 14px 10px}.tdu .fish.slim{width:auto}
.tdu .stick{top:calc(100% - var(--b) - 74px);left:calc(var(--l) + 74px)}
.tdu .saved{bottom:auto;top:calc(var(--t) + 56px);right:auto;left:50%;transform:translateX(-50%)}
.tdu .wrap{padding:4px max(4px,env(safe-area-inset-right)) 4px max(4px,env(safe-area-inset-left))}.tdu .sheet:not(.auto){height:100%;--w:820px!important}.tdu .sheet.auto{--w:600px!important}.tdu .stackbtns{grid-template-columns:1fr 1fr}.tdu .stackbtns .btn:first-child{grid-column:1/-1}
.tdu .head{min-height:52px;padding-top:2px;padding-bottom:2px}.tdu .bar{padding-top:8px}.tdu .scroll{padding-top:12px}.tdu .foot{padding:10px 18px}
.tdu .split .foot{width:262px}
.tdu .level{grid-template-columns:44px 1fr;padding:9px 12px}.tdu .level>svg{width:42px;height:42px}.tdu .level p{font-size:14px}
.tdu .menu{flex-direction:row;align-items:center;justify-content:space-between;gap:20px;padding:calc(var(--t) + 6px) calc(var(--r) + 10px) calc(var(--b) + 6px) calc(var(--l) + 14px);background:linear-gradient(90deg,rgba(17,55,78,.25),transparent 60%)}
.tdu .menu .logo{width:min(46vw,390px);margin:0}.tdu .post{width:300px;margin:0;gap:5px;padding-top:44px}.tdu .plank{min-height:46px;font-size:18px;padding-top:4px;padding-bottom:5px}.tdu .plank.main{min-height:50px;font-size:21px}
.tdu .demo{top:auto;bottom:calc(var(--b) + 4px);left:calc(var(--l) + 8px);height:34px}
}
@media (max-width:374px){.tdu .head{padding-left:14px}.tdu .head h2{font-size:21px}.tdu .head button{min-width:44px}.tdu .clock{gap:4px;padding:0 8px 0 5px}.tdu .clock small{font-size:12px}.tdu .money{padding:0 8px 0 6px;font-size:16px}.tdu .needs{padding:0 3px}.tdu .need{width:35px}.tdu .fore{gap:4px;padding:0 7px}.tdu .slide{grid-template-columns:104px 1fr 66px}.tdu .topbtns{gap:4px}.tdu .topbtns button{width:46px}}
@media (prefers-reduced-motion:reduce){.tdu *,.tdu *::before,.tdu *::after{animation:none!important;transition:none!important}}
`;

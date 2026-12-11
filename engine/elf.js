import {ThumbCPU} from './thumb.js?v=0.3.0';
export function loadElf(buffer){
 const d=new DataView(buffer), bytes=new Uint8Array(buffer), F=0x08000000,R=0x20000000;
 const fail=m=>{throw new Error(m)}, u16=o=>d.getUint16(o,true),u32=o=>d.getUint32(o,true);
 if(d.byteLength<52||u32(0)!==0x464c457f||bytes[4]!==1||bytes[5]!==1||bytes[6]!==1||u16(16)!==2||u16(18)!==40||u32(20)!==1)fail('Esperado ELF32 ARM executável little-endian');
 const off=u32(28),size=u16(42),n=u16(44);
 if(size<32||!n||off+size*n>d.byteLength)fail('Tabela de segmentos inválida');
 const flash=new Uint8Array(65536).fill(255),ram=new Uint8Array(8192),segments=[];let used=0,reserved=0,flashBytes=0;
 const fits=(a,l,b,s)=>a>=b&&a+l<=b+s;
 for(let i=0;i<n;i++){const p=off+i*size;if(u32(p)!==1)continue;const o=u32(p+4),v=u32(p+8),a=u32(p+12),f=u32(p+16),m=u32(p+20);
 if(f>m||o+f>d.byteLength)fail('Segmento truncado');
 if(fits(v,m,F,flash.length)){if(a!==v)fail('Endereço Flash incompatível');}
 else if(fits(v,m,R,ram.length)){reserved=Math.max(reserved,v-R+m);}
 else fail('Segmento fora da memória STM32L052');
 if(f){if(!fits(a,f,F,flash.length))fail('Imagem de carga fora da Flash');flash.set(bytes.subarray(o,o+f),a-F);used=Math.max(used,a-F+f);flashBytes+=f;}
 segments.push({v,a,f,m});}
 if(!segments.length||used<8)fail('Imagem Flash ausente');
 const dv=new DataView(flash.buffer),sp=dv.getUint32(0,true),reset=dv.getUint32(4,true),pc=reset&0xfffffffe;
 if(sp<R||sp>R+ram.length||sp%4||!(reset&1)||!fits(pc,2,F,used))fail('Vetores de reset incompatíveis');
 return {flash,ram,used,reserved,flashBytes,segments,sp,pc,reset,entry:u32(24),xpsr:0x01000000};
}

const $=id=>document.getElementById(id),hex=n=>'0x'+(n>>>0).toString(16).toUpperCase().padStart(8,'0');let image=null;
$('elfFile').onchange=async e=>{stop();cpu=null;render();image=null;$('elfReset').disabled=true;$('elfDump').textContent='';const f=e.target.files[0];if(!f){$('elfInfo').textContent='Nenhum firmware';return;}try{if(f.size>32*1024*1024)throw Error('Limite de 32 MiB');image=loadElf(await f.arrayBuffer());cpu=new ThumbCPU(image);render();$('elfInfo').textContent=f.name+' · '+f.size+' bytes\nELF32 ARM little-endian\nFlash: '+image.used+' / 65536 bytes (extensão da imagem)\nSRAM reservada: '+image.reserved+' / 8192 bytes\nEntry: '+hex(image.entry)+'\nSP: '+hex(image.sp)+' | PC: '+hex(image.pc)+' | xPSR: '+hex(image.xpsr)+'\n'+image.segments.map(s=>'LOAD VMA '+hex(s.v)+' LMA '+hex(s.a)+' FILE '+s.f+' MEM '+s.m).join('\n')+'\nCPU Thumb experimental disponível.';$('elfReset').disabled=false;dump();}catch(err){$('elfInfo').textContent='Erro: '+err.message;}};
function dump(){if(!image)return;const ram=$('elfRegion').value==='ram',a=ram?image.ram:image.flash,base=ram?0x20000000:0x08000000;const o=Number($('elfOffset').value);if(!Number.isInteger(o)||o<0||o>=a.length){$('elfDump').textContent='Offset inválido';return;}$('elfDump').textContent=Array.from({length:Math.min(16,Math.ceil((a.length-o)/16))},(_,i)=>hex(base+o+i*16)+'  '+Array.from(a.slice(o+i*16,o+i*16+16),v=>v.toString(16).padStart(2,'0')).join(' ')).join('\n');}
$('elfRegion').onchange=dump;$('elfOffset').oninput=dump;$('elfReset').onclick=()=>{if(image){stop();cpu.reset();render();dump();}};

let cpu=null,timer=null,status='Aguardando ELF',buttons=[false,false];
window.addEventListener('phi-rotation',e=>{if(!cpu||!e.detail.connected)return;const {index,direction}=e.detail,b=index===0?0x40010800:0x40011400,port=index===0?'A':'B',pins=index===0?[2,3]:[4,5],seq=[0,2,3,1];let phase=0;for(let j=0;j<4;j++){let old=seq[phase];phase=(phase+direction+4)%4;let next=seq[phase];cpu.mmio.setInput(port,pins[0],next&2);cpu.mmio.setInput(port,pins[1],next&1);cpu.mmio.encoderEdge(b,old,next);}render();});
function syncInputs(){if(cpu){cpu.mmio.setInput('A',4,buttons[0]);cpu.mmio.setInput('B',3,buttons[1]);}}
window.addEventListener('phi-inputs',e=>{buttons=e.detail.buttons;syncInputs();render();});
function stop(){if(timer!==null)clearInterval(timer);timer=null}
function render(){syncInputs();if(cpu){window.dispatchEvent(new CustomEvent('phi-display',{detail:{events:cpu.mmio.displayEvents.splice(0),bytes:cpu.mmio.spiBytes,latches:cpu.mmio.latches}}));}else window.dispatchEvent(new CustomEvent('phi-display',{detail:null}));$('tickInfo').textContent=cpu?'CTRL '+hex(cpu.mmio.reg.get(0xe000e010))+' | LOAD '+cpu.mmio.reg.get(0xe000e014)+' | VAL '+cpu.mmio.reg.get(0xe000e018)+'\nEventos: '+cpu.mmio.wraps+' | IRQ: '+cpu.irqCount+' | Pending: '+Number(cpu.mmio.pending)+' | PRIMASK: '+cpu.primask:'Nenhum firmware';$('mmioTrace').textContent=cpu?'Acessos MMIO: '+cpu.mmio.count+'\nSPI1 bytes: '+cpu.mmio.spiBytes+' | Latch PA9: '+cpu.mmio.latches+'\nTIM21 CNT: '+cpu.mmio.reg.get(0x40010824)+' | TIM22 CNT: '+cpu.mmio.reg.get(0x40011424)+'\nPA4: '+Number(buttons[0])+' | PB3: '+Number(buttons[1])+'\n'+cpu.mmio.trace.join('\n'):'Nenhum acesso';for(const id of ['cpuRun','cpuStep','cpuPause','cpuReset'])$(id).disabled=!cpu;$('cpuRegs').textContent=cpu?Array.from(cpu.r,(v,i)=>'R'+i.toString().padStart(2,' ')+' '+hex(v)).join('\n')+'\nN '+cpu.n+' Z '+cpu.z+' C '+cpu.c+' V '+cpu.v+' T 1\nInstruções: '+cpu.steps+'\n'+status:'Nenhum firmware';}
function execute(n){if(!cpu)return;try{for(let i=0;i<n;i++){let p=cpu.r[15],h=cpu.step();status=hex(p)+' · opcode '+h.toString(16).padStart(4,'0');}}catch(e){stop();status='PARADA '+hex(cpu.r[15])+' · '+e.message;}render();dump()}
$('cpuStep').onclick=()=>{stop();execute(1)};$('cpuRun').onclick=()=>{if(cpu&&timer===null){timer=setInterval(()=>execute(100),30)}};$('cpuPause').onclick=()=>{stop();render()};$('cpuReset').onclick=()=>{stop();if(cpu){cpu.reset();status='Reset';render();dump()}};render();

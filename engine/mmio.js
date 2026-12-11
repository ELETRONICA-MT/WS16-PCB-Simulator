// Initial functional register models; unknown registers trap.
export class MMIO {
 constructor(){this.reset()}
 reset(){this.reg=new Map();this.inputs=new Map();this.displayEvents=[];this.spiBytes=0;this.latches=0;this.trace=[];this.count=0;this.pending=false;this.wraps=0;this.i2c=new Map();const add=(a,v=0)=>this.reg.set(a,v>>>0);
 for(const a of [0xe000e010,0xe000e014,0xe000e018,0xe000e01c,0xe000ed20])add(a);add(0x40022000);add(0x40021000,0x300);add(0x40021004);add(0x4002100c);add(0x40021010);add(0x40021014);add(0x40021018);add(0x4002101c);add(0x40021020);add(0x40021024);add(0x40021028);add(0x4002102c);add(0x40021030);add(0x40021034);add(0x40021038);add(0x4002103c);add(0x40021040);add(0x40021048);add(0x4002104c);add(0x40021050);add(0x40021054);add(0x40007000);add(0x40007004,0x10);
 for(const a of [0xe000e100,0xe000e180,0xe000e200,0xe000e280,...Array.from({length:8},(_,i)=>0xe000e400+4*i)])add(a);
 for(const off of [0,4,8,12,16,20,24,32,36,40,44,52,56,60,64])add(0x40000000+off,off===44?0xffffffff:0);
 for(const base of [0x40013000,0x40003800])for(const off of [0,4,8,12,16,20,24,28,32])add(base+off,off===8?2:0);
 for(const base of [0x40005400,0x40005800]){for(const off of [0,4,8,12,16,20,24,28,32,36,40])add(base+off,off===24?1:0);this.i2c.set(base,{left:0,read:false,auto:false,reload:false,active:false,preloaded:false});}
 // STM32L0: SYSCFG at 0x40010000; TIM21 and TIM22 on APB2.
 for(const off of [0,4,8,12,16,20,24,28])add(0x40010000+off);
 for(const base of [0x40010800,0x40011400])for(const off of [0,4,8,12,16,20,24,32,36,40,44,52,56,80])add(base+off,off===44?0xffff:0);
 for(const off of [0,4,8,12,16,20])add(0x40010400+off);
 for(const base of [0x50000000,0x50000400,0x50000800,0x50001c00])for(const off of [0,4,8,12,16,20,24,28,32,36,40])add(base+off,off===0?0xffffffff:0);
 }
 encoderEdge(b,old,next){const r=this.reg,mode=r.get(b+8)&7;if(!(r.get(b)&1)||![1,2,3].includes(mode))return;const seq=[0,2,3,1],d=(seq.indexOf(next)-seq.indexOf(old)+4)%4;if(d!==1&&d!==3)return;const changed=old^next;if(mode===1&&changed!==2||mode===2&&changed!==1)return;const arr=r.get(b+44)&65535,cnt=r.get(b+36)&65535,dir=d===1?1:-1;let n=dir>0?(cnt>=arr?0:cnt+1):(cnt===0?arr:cnt-1);r.set(b+36,n);r.set(b,(r.get(b)&~16)|(dir<0?16:0));if(dir>0&&cnt>=arr||dir<0&&cnt===0)r.set(b+16,r.get(b+16)|1);}
 setInput(port,pin,level){const b=port==='A'?0x50000000:port==='B'?0x50000400:0;if(!b||!Number.isInteger(pin)||pin<0||pin>15)throw Error('GPIO inválido');let v=this.inputs.get(b)||0;this.inputs.set(b,level?v|(1<<pin):v&~(1<<pin));}
 gpioInput(b){let v=this.inputs.get(b)||0,mode=this.reg.get(b),odr=this.reg.get(b+20);for(let i=0;i<16;i++)if(((mode>>>(2*i))&3)===1)v=(v&~(1<<i))|(odr&(1<<i));return v&65535;}
 access(a,w,write,value){const base=(a&~3)>>>0,shift=(a&3)*8;if(!this.reg.has(base)||![1,2,4].includes(w)||(a&3)+w>4||a%w)throw Error('MMIO não implementado: 0x'+a.toString(16));let old=this.reg.get(base),mask=w===4?0xffffffff:(2**(w*8)-1),v=old;
 const ib=base>=0x40005400&&base<=0x40005428?0x40005400:base>=0x40005800&&base<=0x40005828?0x40005800:0;
 if(ib){let result=this.i2cAccess(ib,base-ib,w,shift,write,value,mask);this.count++;this.trace.push((write?'W':'R')+w+' 0x'+a.toString(16)+' = 0x'+((write?value:result)>>>0).toString(16));if(this.trace.length>24)this.trace.shift();return result;}
 if(write){v=((old&~(mask<<shift))|((value&mask)<<shift))>>>0;
 if([0xe000e100,0xe000e180,0xe000e200,0xe000e280].includes(base)){let target=(base&~0x80)>>>0,oldBits=this.reg.get(target),bits=(value&mask)<<shift;v=(base&0x80)?oldBits&~bits:oldBits|bits;this.reg.set(target,v>>>0);this.reg.set(target+0x80,v>>>0);}
 if(base===0x40010414)v=old&~((value&mask)<<shift);
 if(base===0x40010410){let bits=((value&mask)<<shift)>>>0;this.reg.set(0x40010414,(this.reg.get(0x40010414)|bits)>>>0);v=old|bits;}
 if([0x40000014,0x40010814,0x40011414].includes(base)){let t=base-20;if(v&1){this.reg.set(t+36,0);this.reg.set(t+16,this.reg.get(t+16)|1);}v=0;}
 if([0x40000010,0x40010810,0x40011410].includes(base))v=old&v;
 if(base===0xe000e010)v=(old&0x10000)|(v&7);
 if(base===0xe000e014)v&=0xffffff;
 if(base===0xe000e018){v=0;this.reg.set(0xe000e010,this.reg.get(0xe000e010)&~0x10000);}
 if(base===0xe000e01c)v=old;
 if(base===0x40021000){ // ready bits follow oscillator enables, no startup delay
 for(const [on,ready] of [[0,2],[8,9],[16,17],[24,25]])v=(v&~(1<<ready))|((v&(1<<on))?1<<ready:0);}
 if(base===0x4002100c)v=(v&~12)|((v&3)<<2);
 if(base===0x40007004)return old;
 if(base>=0x50000000&&base<0x50002000){const off=base&1023,g=base-off;if(off===16)return old;if(off===24||off===40){let odr=this.reg.get(g+20),set=off===24?v&65535:0,clr=off===24?v>>>16:v&65535;let next=((odr&~clr)|set)&65535;this.reg.set(g+20,next);if(g===0x50000000&&!(odr&512)&&(next&512)){this.displayEvents.push({latch:true});this.latches++;}v=0;}if(off===20){v&=65535;if(g===0x50000000&&!(old&512)&&(v&512)){this.displayEvents.push({latch:true});this.latches++;}}}
 if(base===0x4001300c&&(this.reg.get(0x40013000)&64)){const cr=this.reg.get(0x40013000),n=w===1?8:((cr&2048)?16:8);let bits=[];for(let i=0;i<n;i++)bits.push((value>>((cr&128)?i:n-1-i))&1);this.displayEvents.push({bits});this.spiBytes+=n/8;}
 this.reg.set(base,v>>>0);}
 if(!write&&base>=0x50000000&&base<0x50002000&&(base&1023)===16)v=this.gpioInput(base-16);
 if(!write&&base===0xe000e010)this.reg.set(base,v&~0x10000);
 const result=(v>>>shift)&mask;this.count++;this.trace.push((write?'W':'R')+w+' 0x'+a.toString(16).padStart(8,'0')+' = 0x'+((write?value:result)>>>0).toString(16));if(this.trace.length>24)this.trace.shift();return result>>>0;}
 i2cAccess(b,o,w,shift,write,value,mask){const s=this.i2c.get(b),r=this.reg,a=b+o;let v=r.get(a),isr=r.get(b+24);const finish=()=>{isr&=~6;if(s.reload)isr|=128;else if(s.auto){isr=(isr&~32768)|32;s.active=false;}else isr|=64;};
 if(write){v=((v&~(mask<<shift))|((value&mask)<<shift))>>>0;
 if(o===0&&!(v&1)){s.active=false;s.preloaded=false;isr=1;}
 if(o===4){if(v&0x4000){s.active=false;isr=(isr&~(32768|198))|32;}else if((v&0x2000)||(s.active&&(isr&128))){s.left=(v>>>16)&255;s.read=!!(v&1024);s.auto=!!(v&0x2000000);s.reload=!!(v&0x1000000);s.active=true;isr=(isr&~(0xf6))|32768;const addr=(v&254)>>>1;if((v&0x2000)&&(!(r.get(b)&1)||![0x1d,0x53,0x50,0x68].includes(addr))){isr|=16;s.left=0;if(s.auto){isr=(isr&~32768)|32;s.active=false;}}else {if(!s.read&&s.preloaded&&s.left){s.left--;s.preloaded=false;isr|=1;}if(s.left)isr|=s.read?4:2;else finish();}}v&=~0x6000;}
 if(o===28){isr&=~(v&0x3f38);v=0;}
 if(o===40){if(s.active&&!s.read&&s.left){if(--s.left===0)finish();}else if(!s.active){s.preloaded=true;isr&=~1;}}
 if(o===24){if(value&1){s.preloaded=false;isr|=1;}v=isr;}
 r.set(a,v>>>0);
 }else if(o===36&&s.active&&s.read&&s.left){v=0;if(--s.left===0)finish();}
 r.set(b+24,isr>>>0);return ((v>>>shift)&mask)>>>0;}
 tick(){let c=this.reg.get(0xe000e010);if(!(c&1))return;let v=this.reg.get(0xe000e018);if(v===0)v=this.reg.get(0xe000e014);else if(--v===0){this.wraps++;this.reg.set(0xe000e010,c|0x10000);if(c&2)this.pending=true;}this.reg.set(0xe000e018,v);}
}

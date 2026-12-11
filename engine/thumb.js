import {MMIO} from './mmio.js?v=0.2.5-r2';
export class ThumbCPU{
 constructor(image){this.image=image;this.mmio=new MMIO();this.reset()}
 reset(){this.r=new Uint32Array(16);this.r[13]=this.image.sp;this.r[14]=0xffffffff;this.r[15]=this.image.pc;this.n=this.z=this.c=this.v=0;this.steps=0;this.primask=0;this.active=false;this.irqCount=0;this.image.ram.fill(0);this.mmio.reset()}
 mem(a,w,write,value){a>>>=0;let m,o;if(a>=0x08000000&&a+w<=0x08010000){m=this.image.flash;o=a-0x08000000;if(write)throw Error('Escrita Flash não suportada')}else if(a>=0x20000000&&a+w<=0x20002000){m=this.image.ram;o=a-0x20000000}else return this.mmio.access(a,w,write,value);let d=new DataView(m.buffer,m.byteOffset,m.byteLength);if(write){if(w===1)d.setUint8(o,value);else if(w===2)d.setUint16(o,value,true);else d.setUint32(o,value,true)}else return w===1?d.getUint8(o):w===2?d.getUint16(o,true):d.getUint32(o,true)}
 nz(x){x>>>=0;this.n=x>>>31;this.z=+(x===0);return x}
 add(a,b,c=0){let s=a+b+c,x=s>>>0;this.c=+(s>0xffffffff);this.v=+((~(a^b)&(a^x)&0x80000000)!==0);return this.nz(x)}
 sub(a,b){return this.add(a,(~b)>>>0,1)}
 finishExceptionStep(next,h){this.r[15]=next;this.steps++;this.mmio.tick();return h;}
 enterIRQ(){const r=this.r,handler=this.mem(0x0800003c,4);if(!(handler&1))throw Error('Vetor SysTick inválido');let sp=r[13],a=(sp-32)&~7,x=(0x01000000|(this.n<<31)|(this.z<<30)|(this.c<<29)|(this.v<<28)|((sp&4)?512:0))>>>0;[r[0],r[1],r[2],r[3],r[12],r[14],r[15],x].forEach((v,i)=>this.mem(a+i*4,4,true,v));r[13]=a;r[14]=0xfffffff9;r[15]=handler&~1;this.active=true;this.mmio.pending=false;this.irqCount++;}
 exitIRQ(){let r=this.r,a=r[13],f=Array.from({length:8},(_,i)=>this.mem(a+i*4,4));[0,1,2,3,12,14].forEach((j,i)=>r[j]=f[i]);r[13]=a+32+((f[7]&512)?4:0);this.n=f[7]>>>31;this.z=(f[7]>>>30)&1;this.c=(f[7]>>>29)&1;this.v=(f[7]>>>28)&1;this.active=false;return f[6];}
 step(){if(this.mmio.pending&&!this.active&&!this.primask)this.enterIRQ();let r=this.r,p=r[15],h=this.mem(p,2),next=p+2,d=h&7,s=(h>>3)&7,k=(h>>6)&7,op=(h>>11)&3;const sign=(x,b)=>(x<<(32-b))>>(32-b),rd=i=>i===15?p+4:r[i],branch=x=>{if(x===0xfffffff9&&this.active){next=this.exitIRQ();return;}if(!(x&1))throw Error('Destino não Thumb');next=x&~1},load=(a,w)=>this.mem(a,w),store=(a,w,v)=>this.mem(a,w,true,v);
 if((h&0xf800)===0x1800){let b=h&0x400?k:r[k];r[d]=h&0x200?this.sub(r[s],b):this.add(r[s],b)}
 else if((h&0xe000)===0&&op<3){let a=r[s],i=(h>>6)&31;if(op===0){if(i)this.c=(a>>>(32-i))&1;r[d]=this.nz(a<<i)}else{if(!i)i=32;this.c=(a>>>(i-1))&1;r[d]=this.nz(op===1?(i===32?0:a>>>i):a>>Math.min(i,31))}}
 else if((h&0xe000)===0x2000){let i=h&255,j=(h>>8)&7;if(op===0)r[j]=this.nz(i);if(op===1)this.sub(r[j],i);if(op===2)r[j]=this.add(r[j],i);if(op===3)r[j]=this.sub(r[j],i)}
 else if((h&0xfc00)===0x4000){let a=r[d],b=r[s],o=(h>>6)&15;switch(o){case 0:r[d]=this.nz(a&b);break;case 1:r[d]=this.nz(a^b);break;case 5:r[d]=this.add(a,b,this.c);break;case 6:r[d]=this.add(a,(~b)>>>0,this.c);break;case 8:this.nz(a&b);break;case 9:r[d]=this.sub(0,b);break;case 10:this.sub(a,b);break;case 11:this.add(a,b);break;case 12:r[d]=this.nz(a|b);break;case 13:r[d]=this.nz(Math.imul(a,b));break;case 14:r[d]=this.nz(a&~b);break;case 15:r[d]=this.nz(~b);break;default:{let i=b&255,x=a;if(i){if(o===2){this.c=i<=32?(a>>>(32-i))&1:0;x=i<32?a<<i:0}else if(o===3){this.c=i<=32?(a>>>(i-1))&1:0;x=i<32?a>>>i:0}else if(o===4){this.c=(a>>>Math.min(i-1,31))&1;x=a>>Math.min(i,31)}else if(o===7){let j=i%32;x=j?(a>>>j)|(a<<(32-j)):a;this.c=x>>>31}}r[d]=this.nz(x)}}}
 else if((h&0xfc00)===0x4400){let j=(h&7)|((h>>4)&8),a=rd(j),b=rd((h>>3)&15),o=(h>>8)&3;if(o===3){if(h&128)r[14]=(p+2)|1;branch(b)}else if(o===1)this.sub(a,b);else{let x=o===0?(a+b)>>>0:b;if(j===15)next=x&~1;else r[j]=x}}
 else if((h&0xf800)===0x4800)r[(h>>8)&7]=load(((p+4)&~3)+4*(h&255),4);
 else if((h&0xf000)===0x5000){let a=(r[s]+r[k])>>>0,o=(h>>9)&7;if(o<3)store(a,[4,2,1][o],r[d]);else r[d]=o===3?sign(load(a,1),8):o===4?load(a,4):o===5?load(a,2):o===6?load(a,1):sign(load(a,2),16)}
 else if((h&0xe000)===0x6000||(h&0xf000)===0x8000){let w=(h&0xf000)===0x8000?2:(h&0x1000)?1:4,a=(r[s]+((h>>6)&31)*w)>>>0;if(h&0x800)r[d]=load(a,w);else store(a,w,r[d])}
 else if((h&0xf000)===0x9000){let a=r[13]+4*(h&255),j=(h>>8)&7;if(h&0x800)r[j]=load(a,4);else store(a,4,r[j])}
 else if((h&0xf000)===0xa000)r[(h>>8)&7]=((h&0x800?r[13]:(p+4)&~3)+4*(h&255))>>>0;
 else if((h&0xff00)===0xb000)r[13]+= (h&128?-1:1)*4*(h&127);
 else if((h&0xfe00)===0xb400||(h&0xfe00)===0xbc00){let pop=!!(h&0x800),list=[];for(let i=0;i<8;i++)if(h&(1<<i))list.push(i);if(h&256)list.push(pop?15:14);let a=pop?r[13]:r[13]-4*list.length;for(let i of list){if(pop){let x=load(a,4);if(i===15){if(x===0xfffffff9&&this.active){r[13]+=4*list.length;next=this.exitIRQ();a+=4;return this.finishExceptionStep(next,h);}branch(x);}else r[i]=x}else store(a,4,r[i]);a+=4}r[13]+=4*list.length*(pop?1:-1)}
 else if((h&0xf000)===0xc000){let j=(h>>8)&7,a=r[j],pop=!!(h&0x800);for(let i=0;i<8;i++)if(h&(1<<i)){if(pop)r[i]=load(a,4);else store(a,4,r[i]);a+=4}if(!pop||!(h&(1<<j)))r[j]=a}
 else if((h&0xf000)===0xd000&&((h>>8)&15)<14){let cond=[this.z,!this.z,this.c,!this.c,this.n,!this.n,this.v,!this.v,this.c&&!this.z,!this.c||this.z,this.n===this.v,this.n!==this.v,!this.z&&this.n===this.v,this.z||this.n!==this.v][(h>>8)&15];if(cond)next=p+4+2*sign(h&255,8)}
 else if((h&0xf800)===0xe000)next=p+4+2*sign(h&2047,11);
 else if((h&0xf800)===0xf000){let q=load(p+2,2);if((q&0xd000)!==0xd000)throw Error('Thumb32 não suportado');let S=(h>>10)&1,I1=1^((q>>13)&1)^S,I2=1^((q>>11)&1)^S;next=p+4+sign((S<<24)|(I1<<23)|(I2<<22)|((h&1023)<<12)|((q&2047)<<1),25);r[14]=(p+4)|1}
 else if((h&0xff00)===0xb200){let a=r[s],o=(h>>6)&3;r[d]=o===0?sign(a&65535,16):o===1?sign(a&255,8):o===2?a&65535:a&255;}
 else if((h&0xff00)===0xba00){let a=r[s],o=(h>>6)&3;if(o===0)r[d]=(a>>>24)|((a>>>8)&0xff00)|((a&0xff00)<<8)|(a<<24);else if(o===1)r[d]=((a&0xff00ff00)>>>8)|((a&0x00ff00ff)<<8);else if(o===3)r[d]=sign(((a&255)<<8)|((a>>>8)&255),16);else throw Error('Opcode reservado: 0x'+h.toString(16));}
 else if(h===0xb662)this.primask=0;
 else if(h===0xb672)this.primask=1;
 else if(h!==0xbf00&&h!==0x46c0)throw Error('Opcode não suportado: 0x'+h.toString(16));
 r[15]=next;this.steps++;this.mmio.tick();return h}
}

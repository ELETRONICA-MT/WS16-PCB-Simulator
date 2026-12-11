export class HC595Chain {
 constructor(){this.reset()}
 reset(){this.shift=0;this.output=0;this.clock=0;this.latch=0;this.edges=0}
 pins(data,clock,latch){if(clock&&!this.clock){this.shift=((this.shift<<1)|(data?1:0))&0xffffff;this.edges++}if(latch&&!this.latch)this.output=this.shift;this.clock=clock;this.latch=latch}
 send(bytes){for(const byte of bytes)for(let bit=7;bit>=0;bit--){const d=(byte>>bit)&1;this.pins(d,0,0);this.pins(d,1,0)}}
 commit(){this.pins(0,0,0);this.pins(0,0,1)}
 get outputs(){return [this.output&255,(this.output>>8)&255,(this.output>>16)&255]}
}
export const columns=[32,1,2,8,4,16,64,128], rows=[128,32,1,64,16,2,8,4];
export function decode(chain,x,y){const [c,r1,r2]=chain.outputs;return Boolean((c&columns[7-y])&255)&&Boolean((x<8?r2:r1)&rows[x%8])}
export function encode(pattern,col){let a=0,b=0;for(let x=0;x<16;x++)if(pattern(x,7-col)){if(x<8)b|=rows[x];else a|=rows[x-8]}return [b,a,columns[col]]}
export function scan(chain,pattern){const frame=Array.from({length:8},()=>Array(16).fill(false));for(let c=0;c<8;c++){chain.send(encode(pattern,c));chain.commit();for(let y=0;y<8;y++)for(let x=0;x<16;x++)frame[y][x] ||= decode(chain,x,y)}return frame}
export function selfTest(){const c=new HC595Chain();c.send([0x12,0x34,0x56]);if(c.output!==0)throw Error('Latch isolation');c.commit();if(c.outputs.join(',')!=='86,52,18')throw Error('Cascade');for(let y=0;y<8;y++)for(let x=0;x<16;x++){const f=scan(c,(a,b)=>a===x&&b===y);if(!f[y][x]||f.flat().filter(Boolean).length!==1)throw Error('Pixel mapping')}return '130 testes OK'}

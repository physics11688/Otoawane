/* Reflect-8 schedule based on gen740/algorithm (MIT), 2026-12-28.
 * https://github.com/gen740/algorithm/tree/main/fft/reflect-fft
 * Copyright (c) 2026 gen740. See licenses/Reflect-FFT-MIT.txt.
 * The WASM below is reproducible with scripts/generate_reflect_fft.py.
 * Each f64x2 lane executes one independent 8-point merge.
 *
 * MIT License
 * 
 * Copyright (c) 2026 gen740
 * 
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * 
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * 
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
(function(root){
  'use strict';
  // BEGIN GENERATED WASM
  const SIMD = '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';
  const RELAXED = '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';
  // END GENERATED WASM
  const supportedSize=m=>Number.isInteger(m)&&m>=64&&m<=8192&&(m&(m-1))===0;
  function create(mode='auto'){
    if(typeof WebAssembly==='undefined')return null;
    let module,kind;
    for(const candidate of mode==='auto'?['relaxed','simd']:[mode]){
      if(candidate!=='relaxed'&&candidate!=='simd')continue;
      try{
        const binary=Uint8Array.from(atob(candidate==='relaxed'?RELAXED:SIMD),s=>s.charCodeAt(0));
        if(!WebAssembly.validate(binary))continue;
        module=new WebAssembly.Module(binary);kind=candidate;break;
      }catch{}
    }
    if(!module)return null;
    const plans=new Map();
    // Separate memory per hot FFT size: switching lengths never regenerates twiddles.
    function prepare(m){
      if(plans.has(m))return plans.get(m);
      const wasm=new WebAssembly.Instance(module).exports;
      const stages=[];let child=2,offset=4*m;
      // Stage 1 was already done when packing the zero-padded real input.
      // For 8,192 complex points, one radix-2 stage then four radix-8 stages
      // wins on the tested V8 host. At 4,096, put the remainder at the end.
      if(Math.log2(m)%3===1){stages.push({radix:2,start:4,stop:4});child=4}
      while(child*8<=m){
        const size=child*8;
        stages.push({radix:8,child,cos:offset*8,sin:(offset+size)*8});
        offset+=2*size;child=size;
      }
      if(child<m)stages.push({radix:2,start:child*2,stop:m});
      const needed=offset*8-wasm.memory.buffer.byteLength;
      if(needed>0)wasm.memory.grow(Math.ceil(needed/65536));
      const memory=wasm.memory.buffer;
      const re=new Float64Array(memory,0,m),im=new Float64Array(memory,m*8,m);
      const cos=new Float64Array(memory,m*16,m),sin=new Float64Array(memory,m*24,m);
      for(let len=4;len<=m;len*=2){
        const half=len/2;
        for(let j=0;j<half;j++){const a=-2*Math.PI*j/len;cos[half-2+j]=Math.cos(a);sin[half-2+j]=Math.sin(a)}
      }
      for(const stage of stages){
        if(stage.radix!==8)continue;
        const h=stage.child,size=h*8,c=new Float64Array(memory,stage.cos,size),s=new Float64Array(memory,stage.sin,size);
        for(let q=0;q<8;q++)for(let j=0;j<h;j++){
          const a=-2*Math.PI*q*j/size;c[q*h+j]=Math.cos(a);s[q*h+j]=Math.sin(a);
        }
      }
      const result={wasm,re,im,stages};
      if(plans.size>=2)plans.delete(plans.keys().next().value);
      plans.set(m,result);return result;
    }
    function transform(plan,x,pack){
      const m=plan.m;
      if(!supportedSize(m))return false;
      const p=prepare(m);
      pack(plan,x,p.re,p.im);
      for(const stage of p.stages){
        if(stage.radix===8)p.wasm.stage8(0,m*8,stage.cos,stage.sin,m,stage.child);
        else p.wasm.radix2(0,m*8,m*16,m*24,m,stage.start,stage.stop);
      }
      return p; // views are reused; the caller consumes them synchronously
    }
    return {kind,transform,prepare,supportedSize};
  }
  const api={create,supportedSize};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.OtoReflectFFT=api;
})(globalThis);

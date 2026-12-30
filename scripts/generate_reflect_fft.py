"""Build the two SIMD modules from the attributed 47-gate Reflect-8 circuit.
No external compiler, downloads, or Python packages are required.
Run from the repository root: python3 scripts/generate_reflect_fft.py
"""
import base64, json, struct
from pathlib import Path

def u(n):
 b=[]
 while n>=128:b.append((n&127)|128);n>>=7
 return bytes(b+[n])
def s(n):
 b=[]
 while True:
  v=n&127;n>>=7
  if (n==0 and not v&64) or (n==-1 and v&64):return bytes(b+[v])
  b.append(v|128)
def vec(b):return u(len(b))+b
def name(s):return vec(s.encode())
def sec(i,p):return bytes([i])+vec(p)
def op(i,*xs):return bytes([i])+b''.join(xs)
def loc(i):return op(0x20,u(i))
def setl(i,x):return x+op(0x21,u(i))
def c(i):return op(0x41,s(i))
def iadd(a,b):return a+b+b'\x6a'
def imul(a,b):return a+b+b'\x6c'
def isub(a,b):return a+b+b'\x6b'
def simd(i,*a):return b''.join(a)+b'\xfd'+u(i)
def vconst(x):return simd(12)+struct.pack('<dd',x,x)
def add(a,b):return simd(240,a,b)
def sub(a,b):return simd(241,a,b)
def mul(a,b):return simd(242,a,b)
def neg(a):return simd(237,a)
def nmadd(a,b,c,relaxed):return simd(0x108,a,b,c) if relaxed else sub(c,mul(a,b))
def ld(addr):return simd(0,addr)+u(3)+u(0)
def st(addr,val):return simd(11,addr,val)+u(3)+u(0)
def madd(a,b,c,relaxed):return simd(0x107,a,b,c) if relaxed else add(mul(a,b),c)
def loop(cond,body,inc):
 return b'\x02\x40\x03\x40'+cond+op(0x0d,u(1))+body+inc+op(0x0c,u(0))+b'\x0b\x0b'
def ge(a,b):return a+b+b'\x4f'
def addr(base,ind):return iadd(loc(base),imul(ind,c(8)))
def reverse(x,bits):return int(f'{x:0{bits}b}'[::-1],2)
def stage(radix,relaxed,plan):
 # params r,i,cos,sin,m,child. loc 6 group,7 j,8 n,9 base. Vector locals 10+wire-1.
 n=radix
 def w(k):return loc(9+abs(k)) if k>0 else neg(loc(9+abs(k)))
 def ptr(base,q):return addr(base,iadd(loc(9),imul(c(reverse(q,n.bit_length()-1)),loc(5))))
 def tw(base,q):return addr(base,iadd(loc(7),imul(c(q),loc(5))))
 body=setl(9,iadd(loc(6),loc(7)))
 for q in range(n):
  re,im=ld(ptr(0,q)),ld(ptr(1,q))
  if q:
   # Two temp locals at end for input and twiddles.
   t=10+2*n+len(plan['ops'])
   body+=setl(t,re)+setl(t+1,im)+setl(t+2,ld(tw(2,q)))+setl(t+3,ld(tw(3,q)))
   ar,ai,cr,ci=map(loc,range(t,t+4))
   re=nmadd(ai,ci,mul(ar,cr),relaxed)
   im=madd(ar,ci,mul(ai,cr),relaxed)
  body+=setl(10+2*q,re)+setl(11+2*q,im)
 for idx,(a,b,k) in enumerate(plan['ops'],2*n+1):
  y=w(a);x=w(b)
  expr=add(y,x) if k==1 else sub(y,x) if k==-1 else madd(vconst(k),x,y,relaxed)
  body+=setl(9+idx,expr)
 for j,(a,b) in enumerate(plan['outputs']):
  k=(-j)%n
  ind=iadd(loc(9),imul(c(k),loc(5)))
  body+=st(addr(0,ind),w(a))+st(addr(1,ind),w(b))
 # body only valid if child even
 body=setl(7,c(0))+loop(ge(loc(7),loc(5)),body,setl(7,iadd(loc(7),c(2))))
 body=setl(8,imul(loc(5),c(n)))+setl(6,c(0))+loop(ge(loc(6),loc(4)),body,setl(6,iadd(loc(6),loc(8))))
 locals=u(2)+u(4)+b'\x7f'+u(2*n+len(plan['ops'])+4)+b'\x7b'
 return vec(locals+body+b'\x0b')
def radix2():
 # r,i,cos,sin,m,startLen,stopLen; locals len=7,half=8,g=9,j=10,a=11,b=12,k=13, ar=14,ai=15,br=16,bi=17,c=18,s=19,v=20,w=21
 # cos/sin packed legacy table: index half-2+j
 body=setl(11,iadd(loc(9),loc(10)))+setl(12,iadd(loc(11),loc(8)))+setl(13,iadd(isub(loc(8),c(2)),loc(10)))
 for l,base,ix in [(14,0,11),(15,1,11),(16,0,12),(17,1,12),(18,2,13),(19,3,13)]:body+=setl(l,ld(addr(base,loc(ix))))
 body+=setl(20,sub(mul(loc(16),loc(18)),mul(loc(17),loc(19))))+setl(21,add(mul(loc(16),loc(19)),mul(loc(17),loc(18))))
 for base,ix,val in [(0,11,add(loc(14),loc(20))),(0,12,sub(loc(14),loc(20))),(1,11,add(loc(15),loc(21))),(1,12,sub(loc(15),loc(21)))]:body+=st(addr(base,loc(ix)),val)
 body=setl(10,c(0))+loop(ge(loc(10),loc(8)),body,setl(10,iadd(loc(10),c(2))))
 body=setl(9,c(0))+loop(ge(loc(9),loc(4)),body,setl(9,iadd(loc(9),loc(7))))
 body=setl(8,loc(7)+c(1)+b'\x76')+body
 body=setl(7,loc(5))+loop(ge(loc(7),iadd(loc(6),c(1))),body,setl(7,imul(loc(7),c(2))))
 return vec(u(2)+u(7)+b'\x7f'+u(8)+b'\x7b'+body+b'\x0b')
# The schedule was emitted by gen740/algorithm's MIT-licensed
# reflect.plan(8, policy="short"), not the GPL FFTW patch.
# See licenses/Reflect-FFT-MIT.txt.
root = Path(__file__).resolve().parent.parent
plan = json.loads((root / "scripts/reflect8-schedule.json").read_text())
assert len(plan["ops"]) == 47 and len(plan["outputs"]) == 8
modules = []
for relaxed in (False, True):
    types = u(2)+b'\x60'+u(6)+b'\x7f'*6+b'\x00'+b'\x60'+u(7)+b'\x7f'*7+b'\x00'
    funcs = u(2)+b'\x00\x01'
    mem = b'\x01\x00\x01'
    exports = u(3)+name("memory")+b'\x02\x00'+name("stage8")+b'\x00\x00'+name("radix2")+b'\x00\x01'
    body = u(2)+stage(8,relaxed,plan)+radix2()
    module = b'\x00asm\x01\x00\x00\x00'+sec(1,types)+sec(3,funcs)+sec(5,mem)+sec(7,exports)+sec(10,body)
    modules.append(base64.b64encode(module).decode())
target = root / "js/reflect-fft.js"
source = target.read_text()
begin = "  // BEGIN GENERATED WASM"
end = "  // END GENERATED WASM"
prefix, rest = source.split(begin,1)
_, suffix = rest.split(end,1)
generated = "\n" + "\n".join(f"  const {key} = '{value}';" for key,value in zip(("SIMD", "RELAXED"),modules)) + "\n"
target.write_text(prefix+begin+generated+end+suffix)

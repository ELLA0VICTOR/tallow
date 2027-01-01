// Tallow's room. One picture per light, mixed live, so the light is the real light of that scene.
// Nothing in here knows about jobs or money. Give it a life (0 to 100), a shelf, and an awake flag.
const FRAG = `#version 300 es
precision highp float; precision highp int;
in vec2 v; out vec4 O;
uniform sampler2D cA,cB,sky,sun,alphaT,depthT,cand,outs,outA,desk;
uniform vec2 res,fit,off,par; uniform float t,mixAB,I,lean,puff,dens,sunAmt,skyAmt,lifeN,dawn,reveal,ember,grain,shade,snow,flame,scA,scS,scU,still,tall;
uniform vec3 cT,sT,uT; uniform vec4 win,wout,deskR,candR; uniform vec2 top,topHi,topLo,fl,rimC,rimR,refl; uniform float loMix,deskA,deskB,deskF,candW,hiH,loH; uniform vec4 textR;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=p*2.03+7.1;a*=.5;}return s;}
vec3 dec(vec3 c,float s){return pow(c,vec3(3.4))*s;}
vec3 agx(vec3 c){
  const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  c=A*max(c,1e-10); c=clamp((log2(c)+12.47393)/16.5,0.,1.);
  vec3 x=c,x2=x*x,x4=x2*x2; c=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
  // a little more punch than the neutral look
  float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.26)); l=dot(c,vec3(.2126,.7152,.0722)); c=l+(c-l)*1.36;
  c=B*c; return clamp(c,0.,1.);
}
vec3 skyc(vec2 q){ // q.y 0 top, 1 bottom of the glass
  float y=1.-q.y; float d=dawn;
  vec3 nt=mix(vec3(.012,.022,.056),vec3(.0016,.0036,.016),smoothstep(.40,.95,y));
  vec3 bl=mix(vec3(.16,.15,.24),vec3(.030,.058,.17),smoothstep(.5,1.,y));
  vec3 rs=mix(vec3(1.30,.56,.26),vec3(.62,.34,.46),smoothstep(.46,.72,y)); rs=mix(rs,vec3(.17,.23,.48),smoothstep(.66,1.,y));
  vec3 c=mix(nt,bl,smoothstep(.0,.6,d)); c=mix(c,rs,smoothstep(.5,1.,d));
  float cl=fbm(vec2(q.x*2.6+t*.006,q.y*9.))*fbm(vec2(q.x*5.-t*.004,q.y*16.+3.)); cl=smoothstep(.17,.42,cl)*smoothstep(.62,.2,q.y);
  c+=cl*mix(vec3(.010,.014,.026),vec3(1.0,.42,.30),smoothstep(.45,1.,d))*.55;
  // stars
  vec2 g=q*vec2(46.,62.); vec2 id=floor(g); float r=h2(id); vec2 o=vec2(h2(id+3.1),h2(id+7.7))*.7+.15; float sd=length(fract(g)-o);
  c+=vec3(.8,.88,1.)*step(.80,r)*smoothstep(.13,.0,sd)*(.25+.75*h2(id+1.7))*(.75+.25*sin(t*(.6+r*1.7)+r*40.))*.55*(1.-smoothstep(.1,.62,d));
  return c;
}
float flakes(vec2 q,float s,float sp,float k){ q.x+=.018*sin(t*.31*sp+q.y*7.+k)+t*.004*sp; vec2 g=vec2(q.x*s,(q.y-t*.022*sp)*s*1.35); vec2 id=floor(g); float r=h2(id+k); vec2 o=vec2(.2+.6*h2(id+k+2.),.2+.6*h2(id+k+5.)); float d=length((fract(g)-o)*vec2(1.,.74)); return step(.42,r)*smoothstep(.12*(.5+r*.6),.02,d); }
vec3 outside(vec2 p,vec2 pr){
  vec2 q=(p-wout.xy)/(wout.zw-wout.xy)+pr*.9; vec2 s=clamp(q,.002,.998)*.5;
  vec3 a=dec(texture(outs,s).rgb,1.3),m=dec(texture(outs,s+vec2(.5,0)).rgb,1.3),u=dec(texture(outs,s+vec2(0,.5)).rgb,1.6),g=dec(texture(outs,s+.5).rgb,1.);
  float al=texture(outA,clamp(q,.002,.998)).r;
  float line=smoothstep(q.y-.05,q.y+.22,mix(-.1,1.35,smoothstep(.55,1.,dawn)));
  vec3 L=a*mix(vec3(.007,.016,.046),vec3(.17,.20,.36),smoothstep(.12,1.,dawn))+m*vec3(.050,.086,.165)*(1.-smoothstep(.15,.75,dawn))+u*vec3(2.05,.88,.44)*line*smoothstep(.5,.95,dawn);
  float lampOn=1.-smoothstep(.62,.96,dawn); L+=g*(2.1+.12*sin(t*1.7+q.x*30.))*lampOn;
  float hz=smoothstep(.62,.38,q.y); L=mix(L,skyc(vec2(q.x,.42)),hz*mix(.10,.22,dawn));
  vec3 c=mix(skyc(q),L,al);
  float f=(flakes(q,13.,1.,1.)*.9+flakes(q+.3,20.,.72,9.)*.55+flakes(q+.6,31.,.5,17.)*.3)*snow;
  c+=f*mix(vec3(.10,.13,.20),vec3(.60,.50,.52),smoothstep(.3,1.,dawn));
  return c;
}
vec4 flameAt(vec2 d,float H){ // d in units of flame height, y up from the wick
  float y=d.y; if(y<-.12||y>1.5||abs(d.x)>.8) return vec4(0.);
  float tt=t*(still>.5?.0:1.); float sw=(n2(vec2(tt*2.1,y*1.3-tt*2.6))-.5)*.16*y*y+(n2(vec2(tt*.9,4.))-.5)*.10*y;
  float x=d.x-sw-lean*y*y*.55; float tip=1.+.10*(n2(vec2(tt*3.3,9.))-.5)+puff*.18;
  float yy=y/tip; float k=clamp(yy,0.,1.); float w=.185*pow(sin(3.14159*pow(k,.60)),.86)*(1.-.18*k)+.012;
  w*=1.+.06*(n2(vec2(tt*4.,yy*3.-tt*5.))-.5)*2.*k;
  float inY=smoothstep(-.03,.03,yy)*smoothstep(1.02,.90,yy); float r=abs(x)/w;
  float body=smoothstep(1.12,.35,r)*inY; float core=smoothstep(.80,.05,r)*smoothstep(.10,.34,yy)*smoothstep(1.,.62,yy);
  float dark=exp(-pow(x/.050,2.))*smoothstep(.30,.06,yy)*smoothstep(-.02,.05,yy);
  float edge=smoothstep(.45,1.,r)*smoothstep(1.25,.95,r)*smoothstep(.26,.0,yy)*smoothstep(-.06,.02,yy);
  vec3 c=vec3(1.,.40,.085)*body*3.6+vec3(1.,.70,.33)*core*9.; c*=1.-.72*dark; c*=smoothstep(-.02,.20,yy)*.85+.15; c+=vec3(.10,.24,1.)*edge*.95;
  return vec4(c,clamp(body*1.2,0.,1.)*(1.-.35*dark));
}
void main(){
  vec2 p=(v-.5)*fit+off; float asp=res.x/res.y; float ia=IA;
  float dep=texture(depthT,p).r; vec2 pr=par*(dep-.30); vec2 q=p+pr; 
  vec2 px=1./vec2(IW,IH);
  float a=texture(alphaT,q).r;
  vec3 A=dec(texture(cA,q).rgb,scA),B=dec(texture(cB,q).rgb,scA),S=dec(texture(sky,q).rgb,scS),U=dec(texture(sun,q).rgb,scU);
  // Recover blank paper under the lettering from the same light passes.
  // Sample within the paper so its colour follows the sun and candle.
  vec2 loc=q*vec2(IW,IH);
  vec2 page=tall>.5?vec2(loc.x-9.+.01*(loc.y-1197.),loc.y-1197.+.025*(loc.x-9.))/vec2(76.,83.):
    vec2(loc.x-715.+.09*(loc.y-814.),loc.y-814.-.02*(loc.x-715.))/vec2(109.,126.);
  vec2 edge=min(page,1.-page);
  float mask=smoothstep(0.,.055,min(edge.x,edge.y));
  if(mask>0.){
    vec3 aa=vec3(0.),bb=aa,ss=aa,uu=aa;
    for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
      vec2 shift=clamp(page+vec2(float(i),float(j))*.021,.045,.955)-page;
      vec2 uv=q+shift*(tall>.5?vec2(76.,83.):vec2(109.,126.))*px;
      aa+=texture(cA,uv).rgb; bb+=texture(cB,uv).rgb;
      ss+=texture(sky,uv).rgb; uu+=texture(sun,uv).rgb;
    }
    A=mix(A,dec(aa/25.,scA),mask); B=mix(B,dec(bb/25.,scA),mask);
    S=mix(S,dec(ss/25.,scS),mask); U=mix(U,dec(uu/25.,scU),mask);
  }
  // the thing being made on the desk
  vec3 em=vec3(0.);
  if(reveal>0.){ vec2 dq=(q-deskR.xy)/(deskR.zw-deskR.xy);
    if(all(greaterThan(dq,vec2(0.)))&&all(lessThan(dq,vec2(1.)))){
      vec2 cs=vec2(.2,.5); vec2 e=clamp(dq,vec2(.004),vec2(.996));
      #define T(i) (e+vec2(mod(i,5.),floor(i/5.)))*cs
      vec3 a0=dec(texture(desk,T(deskA)).rgb,scA),b0=dec(texture(desk,T(deskB)).rgb,scA),s0=dec(texture(desk,T(7.)).rgb,scS),u0=dec(texture(desk,T(8.)).rgb,scU); float mk=texture(desk,T(9.)).r;
      float nz=fbm(dq*vec2(9.,7.)*2.4)*.46+.64*(1.-dq.y)-.06; nz=clamp(nz,0.,1.); float th=reveal*1.25; float on=smoothstep(nz-.02,nz+.05,th-.03);
      float soft=smoothstep(.0,.06,dq.x)*smoothstep(.0,.06,dq.y)*smoothstep(1.,.94,dq.x)*smoothstep(1.,.94,dq.y); on=mix(smoothstep(.10,1.,reveal),on,smoothstep(.15,.7,mk)); on*=soft;
      A=mix(A,a0,on);B=mix(B,b0,on);S=mix(S,s0,on);U=mix(U,u0,on);
      float ed=smoothstep(.10,.0,abs(th-.02-nz))*mk*ember*(.7+.3*n2(dq*60.+t*3.)); em=vec3(1.,.23,.03)*ed*2.1; } }
  vec2 fp=vec2((q.x-fl.x)*ia,q.y-fl.y);
  float wob=1.+.055*(1.-still)*sin(atan(fp.y,fp.x)*2.+t*2.3)*smoothstep(.02,.3,length(fp))*(n2(vec2(t*1.4,2.))*2.-1.);
  float near=smoothstep(.12,.70,fl.x-q.x)*(1.-tall); float far=smoothstep(.02,.30+.18*tall,q.x-fl.x)*(1.-.25*tall); vec3 C=mix(A,B,mixAB)*cT*I*wob*(1.+.85*far+.80*near)+S*cT*I*(.045+.055*far+.05*near); vec3 c=C+S*sT*skyAmt+U*uT*sunAmt+em;
  // through the glass
  if(a<.999){ vec3 o=outside(q,-par*.35/(wout.zw-wout.xy)*.55);
    vec2 rf=vec2((q.x-refl.x)*ia,refl.y-q.y)/.030; vec4 rl=flameAt(rf,1.); o+=rl.rgb*.035*I+vec3(1.,.55,.2)*.010*I/(1.+dot(rf,rf)*.9);
    c=mix(o,c,a); }
  // the candle itself
  vec2 cq=q; float dy=top.y-topHi.y, dyL=top.y-topLo.y; float cw=candR.z-candR.x;
  { vec2 e=(cq-vec2(0.,dy)-candR.xy)/vec2(cw,candR.w-candR.y); vec2 eL=(cq-vec2(0.,dyL)-candR.xy)/vec2(cw,candR.w-candR.y);
    float x=(q.x-rimC.x)/rimR.x; float cut=rimC.y+rimR.y*sqrt(max(0.,1.-x*x)); float vis=smoothstep(cut+px.y*.9,cut-px.y*.9,q.y)*step(abs(x),1.);
    float fh=float(textureSize(cand,0).y);
    vec4 k=vec4(0.);
    #define CT(i,z) texture(cand,vec2((clamp(z.x,.01,.99)+i)/8.,z.y*(candR.w-candR.y)*IH/fh)).rgb
    if(e.x>0.&&e.x<1.){
      float yH=clamp(e.y,0.,1.); vec2 ec=vec2(e.x,yH); vec2 el=vec2(eL.x,clamp(eL.y,0.,1.32));
      float aH=CT(3.,ec).r*step(0.,e.y),aL=CT(7.,el).r*step(0.,eL.y);
      vec3 cH=dec(CT(0.,ec),SELF)*cT*I+dec(CT(1.,ec),scS)*sT*skyAmt+dec(CT(2.,ec),scU)*uT*sunAmt;
      vec3 cL=dec(CT(4.,el),SELF)*cT*I+dec(CT(5.,el),scS)*sT*skyAmt+dec(CT(6.,el),scU)*uT*sunAmt;
      k=vec4(mix(cH,cL,loMix),mix(aH,aL,loMix)); }
    // a warm heart: wax lets the light through near the flame
    float hd=(q.y-top.y)*IH/(candW*IW); k.rgb+=vec3(1.,.40,.11)*I*(exp(-max(hd,0.)*.80)*.34+exp(-max(hd,0.)*.22)*.050)*smoothstep(-.4,.2,hd);
    c=mix(c,k.rgb,k.a*vis); }
  // flame, and the air around it
  vec2 fd=vec2((q.x-fl.x)*ia,fl.y-q.y)/ (candW*ia*FH*(.55+.45*flame)); 
  if(flame>.002){ vec4 f=flameAt(fd,1.); c=mix(c,c*.25,f.a*flame*.8)+f.rgb*flame*(.75+.25*I); }
  float r=length(vec2((q.x-fl.x)*ia,(q.y-fl.y+.018))); c+=cT*I*(.060*exp(-r*r*700.)+.022/(1.+r*r*380.)+.0060/(1.+r*r*22.))*dens;
  // smoke after it goes out
  if(puff<-.01){ float up=fl.y-q.y; float sx=(q.x-fl.x)*ia-(.010*sin(up*22.-t*1.6)+.022*(fbm(vec2(up*7.-t*.7,3.))-.5)*smoothstep(0.,.3,up)*3.); float w=.0022+.030*up; float s=exp(-sx*sx/(w*w))*smoothstep(-.005,.02,up)*smoothstep(.46,.05,up)*fbm(vec2(sx*60.,up*20.-t*1.5)); c+=s*(-puff)*mix(vec3(.05,.06,.08),vec3(.62,.50,.42),dawn); }
  // morning light has a body
  if(sunAmt>.001){ float b=q.y*.62+q.x*ia*.33; float s=smoothstep(.35,.65,fbm(vec2(b*9.,2.+t*.01)))*smoothstep(.10,.55,q.x)*smoothstep(1.15,.2,q.y); c+=uT*sunAmt*s*.014;
    vec2 g=vec2(q.x*ia*34.+t*.05,q.y*34.-t*.03+2.*n2(vec2(q.x*3.,t*.05))); vec2 id=floor(g); float rr=h2(id); float dd=length(fract(g)-vec2(h2(id+2.),h2(id+4.))*.8-.1); c+=uT*sunAmt*step(.90,rr)*smoothstep(.07,.0,dd)*.35*(.5+.5*sin(t*.7+rr*50.))*smoothstep(.15,.5,q.x); }
  // quiet behind the words
  vec2 tr=(v-textR.xy)/(textR.zw-textR.xy); float tm=smoothstep(1.18,.55,tr.x)*smoothstep(1.35,.75,tr.y); c*=1.-shade*tm;
  if(tall>.5) c*=mix(1.,.27,smoothstep(.645,.720,v.y));
  vec2 vv=(v-.5)*vec2(1.,.92); c*=1.-.42*dot(vv,vv)*1.15;
  c=agx(c*1.86); c=pow(c,vec3(1.)); 
  float gr=h2(gl_FragCoord.xy+fract(t)*91.)-.5; c+=gr*(grain+.004); O=vec4(c,1.);
}`
const VERT = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=vec2(a.x*.5+.5,.5-a.y*.5); gl_Position=vec4(a,0.,1.); }`
const COPYV = `#version 300 es
in vec2 a; uniform vec4 dst,src; out vec2 v; void main(){ vec2 q=a*.5+.5; vec2 d=mix(dst.xy,dst.zw,q); v=mix(src.xy,src.zw,q); gl_Position=vec4(d*2.-1.,0.,1.); }`
const COPYF = `#version 300 es
precision highp float; in vec2 v; out vec4 O; uniform sampler2D s; uniform float al; void main(){ O=vec4(texture(s,v).rgb,al); }`

const lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}

export async function createRoom(canvas,{base='assets/',manual=false,onLayout=()=>{},onSlow=()=>{}}={}){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:location.hash==='#shot'})
  if(!gl) throw new Error('no webgl2')
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o}
  const prog=(v,f)=>{const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,v));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,f));gl.bindAttribLocation(p,0,'a');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const q=gl.getActiveUniform(p,i);u[q.name]=gl.getUniformLocation(p,q.name)}return{p,u}}
  const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
  const copy=prog(COPYV,COPYF)
  const S={life:83.41,shown:83.41,awake:null,shelf:[],cells:Array(12).fill(null),cellA:Array(12).fill(0),job:null,reveal:0,revealTo:0,ember:0,flare:0,flareTo:0,lean:0,leanTo:0,lit:1,litTo:1,out:false,calm:matchMedia('(prefers-reduced-motion: reduce)').matches,mx:0,my:0,px:0,py:0,scrub:null,sky:null}
  let L=null,dead=false
  const texFrom=(im,linear=true)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,im);for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return{t,w:im.width,h:im.height}}
  const getImg=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(u);const b=await r.blob();try{return await createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'})}catch{return await createImageBitmap(b)}}
  // ---- one layout = one set of pictures
  async function layout(name){
    const dir=base+name+'/'; const m=await(await fetch(dir+'room.json')).json(); const T={},wait={}
    const main=prog(VERT,FRAG.replace(/\bIA\b/g,(m.W/m.H).toFixed(6)).replace(/\bIW\b/g,m.W.toFixed(1)).replace(/\bIH\b/g,m.H.toFixed(1)).replace(/\bSELF\b/g,(m.scale.self||4).toFixed(2)).replace(/\bFH\b/g,'1.72'))
    const need=n=>wait[n]||(wait[n]=getImg(dir+n+'.webp').then(im=>{T[n]=texFrom(im)}).catch(()=>{setTimeout(()=>{wait[n]=null},5000)}))
    const lights={} // light name -> {fbo, tex, dirty}
    const target=n=>{ if(lights[n])return lights[n]; const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,m.W,m.H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return lights[n]={t,f,sig:''} }
    // paint the empty room plus whatever stands in each place, for one light
    const compose=n=>{ const o=target(n); const sig=S.cells.map((k,i)=>k?k+S.cellA[i].toFixed(2):'-').join(); if(o.sig===sig||!T[n])return; const cab=T['cab_'+n]; if(!cab&&S.cells.some(Boolean)&&need('cab_'+n)&&o.sig)return; o.sig=cab?sig:'';
      gl.bindFramebuffer(gl.FRAMEBUFFER,o.f);gl.viewport(0,0,m.W,m.H);gl.useProgram(copy.p);gl.activeTexture(gl.TEXTURE0);gl.uniform1i(copy.u.s,0);gl.disable(gl.BLEND);gl.bindTexture(gl.TEXTURE_2D,T[n].t);gl.uniform4f(copy.u.dst,0,0,1,1);gl.uniform4f(copy.u.src,0,0,1,1);gl.uniform1f(copy.u.al,1);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      if(cab){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.bindTexture(gl.TEXTURE_2D,cab.t);const[x0,y0,x1,y1]=m.cab,cw=x1-x0,ch=y1-y0
        S.cells.forEach((k,i)=>{if(!k)return;const ki=m.kinds.indexOf(k);if(ki<0)return;const pl=((ki-i)%6+6)%6,c=m.cells[i];const a=[c[0]*m.W,c[1]*m.H,c[2]*m.W,c[3]*m.H];const col=pl%3,row=Math.floor(pl/3)
          gl.uniform4f(copy.u.dst,a[0]/m.W,a[1]/m.H,a[2]/m.W,a[3]/m.H);gl.uniform4f(copy.u.src,(col*cw+a[0]-x0)/(3*cw),(row*ch+a[1]-y0)/(2*ch),(col*cw+a[2]-x0)/(3*cw),(row*ch+a[3]-y0)/(2*ch));gl.uniform1f(copy.u.al,S.cellA[i]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)})
        gl.disable(gl.BLEND)}
      gl.bindFramebuffer(gl.FRAMEBUFFER,null) }
    const bracket=l=>{const x=l/100;let i=0;while(i<m.life.length-2&&x<m.life[i+1])i++;const f=clamp((m.life[i]-x)/(m.life[i]-m.life[i+1]));return[i,i+1,f]}
    const at=(arr,l)=>{const[i,j,f]=bracket(l);return[lerp(arr[i][0],arr[j][0],f),lerp(arr[i][1],arr[j][1],f)]}
    // the few pictures the first frame needs
    const[i,j,f]=bracket(S.life); const first=['sky','sun','alpha','depth','cand','outside','outalpha',f<.5?'c'+i:'c'+j]; await Promise.all(first.map(need))
    const rest=()=>{['c'+i,'c'+j,'cab_c'+i,'cab_c'+j,'cab_sky','cab_sun'].forEach(n=>need(n).catch(()=>{}))}; rest()
    return{name,m,T,need,main,lights,compose,bracket,at}
  }
  const want=()=>canvas.clientWidth/canvas.clientHeight<.92?'tall':'wide'
  let q=1,loading=null
  const switchTo=async n=>{ if(loading===n)return; loading=n; const l=await layout(n); if(loading!==n)return; L=l; loading=null; resize(); onLayout(n) }
  function geom(){ const cw=canvas.clientWidth,ch=canvas.clientHeight,ia=L.m.W/L.m.H,a=cw/ch; let fx=1,fy=1,ox=.5,oy=.5; if(S.view){const z=S.view.z; fx=1/z;fy=ia/a/z; if(a<ia){fx=a/ia/z;fy=1/z} return{fx,fy,ox:S.view.x,oy:S.view.y,cw,ch}}
    if(a>ia){fy=ia/a; const lo=fy/2,hi=1-fy/2; oy=clamp(L.name==='wide'?.445:.50,lo,hi)} else {fx=a/ia; ox=1-fx/2; if(L.name==='tall')ox=.5}
    return{fx,fy,ox,oy,cw,ch} }
  const toScreen=(p)=>{const g=geom();return[((p[0]-g.ox)/g.fx+.5)*g.cw,((p[1]-g.oy)/g.fy+.5)*g.ch]}
  function resize(){ const d=Math.min(devicePixelRatio||1,L&&L.name==='tall'?2:1.6)*q; const w=Math.round(canvas.clientWidth*d),h=Math.round(canvas.clientHeight*d); if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h} if(L)onLayout(L.name) }
  const ro=new ResizeObserver(()=>{ if(!L)return; const n=want(); if(n!==L.name)switchTo(n).catch(()=>{}); resize() }); ro.observe(canvas)
  addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;S.mx=e.clientX/innerWidth*2-1;S.my=e.clientY/innerHeight*2-1},{passive:true})
  await switchTo(want())
  let last=performance.now(),T0=last,slow=0,seen=0
  const noise=x=>{const i=Math.floor(x),f=x-i,h=n=>{const s=Math.sin(n*91.7)*43758.5;return s-Math.floor(s)};const u=f*f*(3-2*f);return lerp(h(i),h(i+1),u)}
  function frame(now,force){
    if(dead)return; if(!force&&!manual)requestAnimationFrame(frame)
    if(!L||(document.hidden&&!force))return
    const gap=now-last; if(!force&&gap<(S.job||S.scrub!=null?14:30))return
    const dt=Math.min(.1,gap/1000);last=now; if(!force&&gap>70&&gap<260){if(++slow>14&&q>.55){q*=.8;slow=0;resize();onSlow(q)}}else slow=Math.max(0,slow-.3)
    const m=L.m,t=(now-T0)/1000,ease=(k)=>1-Math.exp(-dt*k)
    const goal=S.scrub??S.life; S.shown+= (goal-S.shown)*(S.calm?1:ease(S.scrub!=null?14:5)); const life=S.shown
    const skyGoal=S.sky??goal; S.skyShown=(S.skyShown??skyGoal)+(skyGoal-(S.skyShown??skyGoal))*(S.calm?1:ease(S.scrub!=null?14:1.6)); const sl=S.skyShown
    const outNow=S.out||life<=.6
    S.lit+=((outNow?0:S.litTo)-S.lit)*ease(outNow?3:S.litTo<S.lit?16:7)
    const wake=S.awake?1:0; S.flare+=((S.flareTo)-S.flare)*ease(4); S.lean+=(S.leanTo-S.lean)*ease(3); S.w=(S.w??wake)+(wake-(S.w??wake))*ease(2.2)
    S.reveal+=(S.revealTo-S.reveal)*ease(3.2); if(S.revealTo===0&&S.reveal<.01)S.reveal=0
    S.ember+=((S.job?1:0)-S.ember)*ease(1.6)
    S.px+=(S.mx-S.px)*ease(3);S.py+=(S.my-S.py)*ease(3)
    let changed=false; S.cells.forEach((k,i)=>{const to=k?1:0;if(S.cellA[i]!==to){S.cellA[i]=S.calm?to:clamp(S.cellA[i]+dt*1.6);changed=true}})
    const[i,j,f]=L.bracket(life); L.need('c'+i).catch(()=>{});L.need('c'+j).catch(()=>{})
    let a='c'+i,b='c'+j,mx=f; if(!L.T[a]&&!L.T[b]){const k=Object.keys(L.T).find(k=>/^c\d$/.test(k));a=b=k}else if(!L.T[a])a=b;else if(!L.T[b])b=a
    for(const n of new Set([a,b,'sky','sun']))L.compose(n)
    const g=geom(); gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);gl.useProgram(L.main.p);const u=L.main.u
    const bind=(n,tex,un)=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,tex);if(u[un])gl.uniform1i(u[un],n)}
    bind(0,L.lights[a].t,'cA');bind(1,L.lights[b].t,'cB');bind(2,L.lights.sky.t,'sky');bind(3,L.lights.sun.t,'sun');bind(4,L.T.alpha.t,'alphaT');bind(5,(L.T.depth||L.T.alpha).t,'depthT');bind(6,L.T.cand.t,'cand');bind(7,L.T.outside.t,'outs');bind(8,L.T.outalpha.t,'outA')
    const dk=S.kind&&L.T['desk_'+S.kind]; if(S.kind&&!dk)L.need('desk_'+S.kind).catch(()=>{}); bind(9,(dk||L.T.alpha).t,'desk')
    const F=(n,...v)=>{if(u[n])gl['uniform'+v.length+'f'](u[n],...v)}
    const dn=smooth(76,0,sl)**1.15, day=smooth(26,1.5,sl)
    const calmT=S.calm?1.7:t; const fk=S.calm?1:1+(noise(t*7)-.5)*.10+(noise(t*2.3+40)-.5)*.10+(noise(t*19+9)-.5)*.045*(1+S.flare*2)
    const base=lerp(.50,.92,S.w)+S.flare*.42; const low=lerp(1,.62,smooth(14,0,life)); const I=base*fk*S.lit*low
    const fsize=(lerp(.52,.90,S.w)+S.flare*.26)*S.lit*lerp(1,.7,smooth(12,0,life))
    F('res',canvas.width,canvas.height);F('fit',g.fx,g.fy);F('off',g.ox,g.oy);const pk=S.calm?0:1;F('par',S.px*.0065*pk,S.py*.004*pk);F('t',calmT);F('mixAB',a===b?0:mx+(S.calm?0:(noise(t*5)-.5)*.06*(mx>.1&&mx<.9?1:0)));F('I',I*3.35);F('lean',S.lean*.8+(S.calm?0:(noise(t*.8+3)-.5)*.10));F('puff',S.lit<.12?-(1-S.lit/.12)*(outNow?.8:1):S.flare*.8);F('dens',1);F('still',S.calm?1:0);F('tall',L.name==='tall'?1:0)
    F('sunAmt',day*.95);F('skyAmt',1);F('dawn',dn);F('lifeN',life/100);F('snow',1-smooth(24,3,sl))
    F('cT',1,.525,.205);const st=[[.020,.040,.105],[.09,.115,.22],[.62,.60,.74]];const s1=smooth(.0,.62,dn),s2=smooth(.55,1,dn);const mixv=k=>lerp(lerp(st[0][k],st[1][k],s1),st[2][k],s2);F('sT',mixv(0)*1.5,mixv(1)*1.5,mixv(2)*1.5);F('uT',1.5,.86,.50)
    F('scA',m.scale.c1||3);F('scS',m.scale.sky);F('scU',m.scale.sun);F('win',...m.win);F('wout',...m.winout)
    F('deskR',m.desk[0]/m.W,m.desk[1]/m.H,m.desk[2]/m.W,m.desk[3]/m.H);F('deskA',i);F('deskB',j);F('reveal',dk?S.reveal:0);F('ember',S.ember)
    F('candR',m.cand[0]/m.W,m.cand[1]/m.H,m.cand[2]/m.W,m.cand[3]/m.H);const tp=L.at(m.top,life);F('top',...tp);F('topHi',...m.top[0]);F('topLo',...m.top[5]);F('loMix',smooth(86,20,life));F('candW',m.candw)
    F('fl',tp[0]+m.candw*.06,tp[1]-m.candw*m.W/m.H*.10);F('rimC',...m.rim.c);F('rimR',m.rim.c[0]-m.rim.l[0],m.rim.f[1]-m.rim.c[1]);F('refl',...L.at(m.refl,life));F('flame',fsize);F('grain',.018)
    const tr=L.name==='wide'?[0,.05,.40,.82]:[0,-.1,1.6,.26];F('textR',...tr);F('shade',L.name==='wide'?lerp(.10,.60,day):lerp(.18,.40,day))
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4); S.onframe&&S.onframe(life); if(!seen){seen=1;canvas.dataset.ready='1'}
  }
  if(!manual)requestAnimationFrame(frame)
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true;canvas.dataset.ready='';S.onlost&&S.onlost()})
  const pct=p=>{const s=toScreen(p);return{x:s[0],y:s[1]}}
  return{
    state:S,
    get layout(){return L.name},
    draw:(ms=16)=>frame(last+ms,true),
    ready:async()=>{const[i,j]=L.bracket(S.life);await Promise.all(['c'+i,'c'+j,'cab_c'+i,'cab_c'+j,'cab_sky','cab_sun'].map(L.need))},
    set(o){Object.assign(S,o)},
    // the page asks where things are, so words and buttons can sit on them
    where:{ sheet:()=>{
      // Corners of the paper below the metal clip, in each camera's pixels.
      const portrait=L.name==='tall'
      const [x,y,w,h]=portrait?[9,1197,76,83]:[715,814,109,126]
      const depth=.20
      const a=pct([x/L.m.W-(S.calm?0:S.px*.0065*depth),y/L.m.H-(S.calm?0:S.py*.004*depth)])
      const g=geom()
      return {...a,w:w/L.m.W*g.cw/g.fx,h:h/L.m.H*g.ch,portrait}
    }, top:()=>pct(L.at(L.m.top,S.shown)), topAt:l=>pct(L.at(L.m.top,l)), cell:i=>{const c=L.m.cells[i],a=pct([c[0],c[1]]),b=pct([c[2],c[3]]);return{x:a.x,y:a.y,w:b.x-a.x,h:b.y-a.y}}, spot:()=>pct(L.m.spot), clip:()=>{const c=L.m.clip,a=pct([c[0],c[1]]),b=pct([c[2],c[3]]);return{x:a.x,y:a.y,w:b.x-a.x,h:b.y-a.y}}, cat:()=>{const c=L.m.cat,a=pct([c[0],c[1]]),b=pct([c[2],c[3]]);return{x:a.x,y:a.y,w:b.x-a.x,h:b.y-a.y}} },
    lifeFromY(y){const a=pct(L.at(L.m.top,100)).y,b=pct(L.at(L.m.top,2)).y;return clamp(100-(y-a)/(b-a)*98,0,100)},
    shelf(items){ const c=Array(12).fill(null); items.slice(-12).forEach((k,i)=>{c[ORDER[i]]=k}); S.cells.forEach((k,i)=>{if(k!==c[i])S.cellA[i]=0}); S.cells=c },
    slotOf:i=>ORDER[i], preload(kind){L.need('desk_'+kind).catch(()=>{})},
    destroy(){dead=true;ro.disconnect()}
  }
}
// places nearest the candle fill first, so the shelf never looks half dark
export const ORDER=[6,9,7,10,3,4,11,8,5,0,1,2]

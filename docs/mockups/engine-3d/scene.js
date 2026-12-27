/*
 * Draws solids: one sun with a shadow, light from the sky and the ground, metals that mirror a plain
 * studio, and ink along every edge, found where the picture's depth or direction jumps. A plane can
 * saw parts open; what it cuts is painted flat. Lengths are millimetres, z is up.
 */
const Scene = (() => {
  const { sin, cos, tan, hypot, PI } = Math;
  const COMMON = `#version 300 es
  precision highp float; precision highp int;`;
  const VS = `${COMMON}
  in vec3 p, n; uniform mat4 body, eye, sun; out vec3 P, N, Q, M; out vec4 S; out float D;
  void main(){ Q = p; M = n; vec4 w = body*vec4(p,1.); P = w.xyz; N = mat3(body)*n; S = sun*w;
    gl_Position = eye*w; D = gl_Position.w; }`;
  const FS = `${COMMON}
  in vec3 P, N, Q, M; in vec4 S; in float D;
  uniform mat4 body; uniform float real; uniform int grain; uniform vec3 axis, mid;
  uniform vec3 at, light; uniform vec4 col; uniform vec2 mat; uniform float id, glow, alpha, saw, two, road, go; uniform vec3 across;
  uniform vec3 sky; uniform highp sampler2DShadow shade;
  layout(location=0) out vec4 C; layout(location=1) out vec4 G;
  float shadow(vec3 n){ vec3 q = S.xyz/S.w*.5+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.) return 1.;
    float b = .0006+.0014*(1.-max(dot(n,light),0.)), s=0.;
    for(int i=0;i<9;i++) s += texture(shade, vec3(q.xy+vec2(i%3-1,i/3-1)/2048.*1.2, q.z-b));
    return s/9.; }
  vec3 studio(vec3 r, float rough){ // what a metal mirrors: a bright ceiling with lamps, a dark floor
    float w = .08+rough*.7, u = smoothstep(-w,w,r.z);
    vec3 c = mix(vec3(.30,.28,.27), vec3(.86,.9,.96), u);
    float lamp = smoothstep(.35+w,.0, abs(r.z-.55))*smoothstep(.5+w,.0,abs(sin(atan(r.y,r.x)*2.+.6))-.1);
    return c + lamp*.75*(1.-rough*.6); }
  float hash(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
  // ---- how a material looks close by: made from the place inside the part, so it has no seams and
  // the inside shows the same grain when the part is cut. Lengths are millimetres.
  float hash3(vec3 p){ uvec3 v = uvec3(ivec3(floor(p))+20000)*1664525u+1013904223u; // pcg3d, Jarzynski and Olano 2020
    v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; return float(v.x)/4294967295.; }
  // turned askew, so that the squares it is made on do not line up with the part's own faces
  const mat3 ASKEW = mat3(0.,.8,.6, -.8,.36,-.48, -.6,-.48,.64);
  float noise(vec3 p){ p=ASKEW*p; vec3 i=floor(p), f=p-i; f=f*f*(3.-2.*f); vec2 e=vec2(0,1);
    return mix(mix(mix(hash3(i),hash3(i+e.yxx),f.x),mix(hash3(i+e.xyx),hash3(i+e.yyx),f.x),f.y),
      mix(mix(hash3(i+e.xxy),hash3(i+e.yxy),f.x),mix(hash3(i+e.xyy),hash3(i+e.yyy),f.x),f.y),f.z); }
  // detail smaller than a pixel is left out, or it glitters when a thing moves
  float fine(vec3 p, float per){ return mix(.5, noise(p), smoothstep(1.3,.2,per)); }
  float fbm(vec3 p, float per){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*fine(p,per); p=ASKEW*p*2.03+17.; per*=2.03; a*=.5; } return s/.9375; }
  /** the material at a place: colour, how rough, how much metal, and how its skin is tilted there */
  void skin(vec3 q, vec3 m, float px, inout vec3 c, inout float ro, inout float me, out vec3 tilt, out float along){
    tilt=vec3(0.); along=0.; vec2 e=vec2(.35,0.); q+=9.7;
    if(grain==1){ // machined: rings round what was turned, straight lines on what was milled
      vec3 g; vec3 r=q-9.7-mid; float h=dot(r,axis), d=length(r-axis*h);
      if(dot(axis,axis)>.5) g=vec3(d*2.6,h*2.6,1.); else { vec3 a=abs(m); g = a.x>a.y&&a.x>a.z ? q*vec3(2.6,.03,2.6) : q*vec3(.03,2.6,2.6); }
      along = fine(g,px*2.6)*.6+fine(g*2.7,px*7.)*.4-.5;
      c*=1.+along*.20; ro+=along*.20+.05*(fbm(q*.05,px*.05)-.5);
      c*=.93+.14*fbm(q*.06,px*.06);
    } else if(grain==2){ // cast in sand
      float a=fbm(q*.9,px*.9); tilt=vec3(a-fbm((q+e.xyy)*.9,px*.9),a-fbm((q+e.yxy)*.9,px*.9),a-fbm((q+e.yyx)*.9,px*.9))*1.7;
      c*=.72+.5*a; ro+=.15*(a-.5);
    } else if(grain==3){ // cut from a trunk: rings, bent by slow noise, and short pores along the grain
      vec3 w=vec3(q.x*.06,q.y,q.z+38.)+4.*(vec3(0.,fbm(q*vec3(.006,.03,.03),0.),fbm(q*vec3(.006,.03,.03)+9.,0.))-.5);
      float ring=fract(length(w.yz)*.21+w.x*.05); ring=smoothstep(0.,.75,ring)*(1.-smoothstep(.86,1.,ring));
      ring=mix(.45,ring,clamp(1.6-px*.6,0.,1.));
      float pore=fine(q*vec3(.09,2.4,2.4),px*2.4);
      c*=mix(1.25,.6,ring)*(.80+.38*pore); ro+=.12*pore; tilt=vec3(0.,1.,1.)*(pore-.5)*.10;
    } else if(grain==4){ // concrete
      float a=fbm(q*.09,px*.09), b=fine(q*.6,px*.6), h=mix(.06,smoothstep(.76,.92,noise(q*.42)*.6+noise(q*1.1)*.4),smoothstep(2.,.5,px));
      c*=(.82+.36*a)*(.94+.12*b)*(1.-.45*h); tilt=vec3(b-.5)*.10;
    } else if(grain==5){ // brick with its mortar: courses along z
      vec3 a=abs(m); vec2 u=(a.z>a.x&&a.z>a.y)?q.xy*vec2(1.,.6):vec2(a.x>a.y?q.y:q.x,q.z); vec2 z=vec2(30.,10.), b=u/z; b.x+=.5*mod(floor(b.y),2.);
      vec2 f=abs(fract(b)-.5)*z; float j=max(smoothstep(13.9,14.4,f.x),smoothstep(4.,4.5,f.y)), v=fbm(q*.5,px*.5);
      c*=(.7+.6*hash3(vec3(floor(b),3.)))*(.7+.6*v); c=mix(c,vec3(.42,.40,.37)*(.8+.4*v),j); tilt=vec3(v-.5)*.25;
    } else if(grain==6){ c*=.75+.5*fbm(q*1.2,px*1.2); ro+=.1*(fine(q*2.,px*2.)-.5); }
    else if(grain==7){ // iron that has rusted in patches
      float a=fbm(q*.05,px*.05)+.35*fbm(q*.3,px*.3), k=smoothstep(.58,.74,a), v=fbm(q*.8,px*.8);
      c=mix(c,mix(vec3(.34,.10,.025),vec3(.12,.035,.015),v),k); me*=1.-k; ro=mix(ro,.95,k); tilt=vec3(v-.5)*.35*k;
    } else if(grain==8){ // paint, moulded plastic: a skin not quite even
      float a=noise(q*.22), k=clamp(1.5-px*.5,0.,1.);
      tilt=vec3(a-noise((q+e.xyy)*.22),a-noise((q+e.yxy)*.22),a-noise((q+e.yyx)*.22))*.07*k; } }
  vec3 room(vec3 d, float ro){ // what stands round it: a grey room, a long window where the light is, one behind
    float u=smoothstep(-.25-ro*.6,.25+ro*.6,d.z); vec3 c=mix(vec3(.17,.16,.15),vec3(.40,.43,.48),u);
    vec3 l=normalize(light); float az=dot(d.xy/max(length(d.xy),.35),normalize(l.xy)), // straight up has no side
       w=.10+ro*.55;
    float a=smoothstep(.72-w,.80+w*.3,az)*smoothstep(-.02-w,.10+w,d.z)*(1.-smoothstep(.80,.92+w,d.z));
    float b=smoothstep(.80-w,.90+w*.3,-az)*smoothstep(.05-w,.2+w,d.z)*(1.-smoothstep(.45,.6+w,d.z));
    float top=smoothstep(.93-w,.97+w*.3,d.z);
    return c+vec3(1.,.96,.90)*a*mix(2.4,.6,ro)+vec3(.80,.90,1.)*(b*mix(1.1,.3,ro)+top*mix(.55,.12,ro)); }
  vec3 lifelike(vec3 v, vec3 n, float s){
    float px=length(fwidth(Q)); vec3 c=col.rgb, tilt; float me=mat.x, ro=mat.y, along;
    skin(Q,normalize(M),px,c,ro,me,tilt,along); ro=clamp(ro,.07,1.);
    n=normalize(n+mat3(body)*tilt);
    vec3 L=light, h=normalize(L+v), r=reflect(-v,n);
    float nl=max(dot(n,L),0.), nv=max(dot(n,v),.04), nh=max(dot(n,h),0.), vh=max(dot(v,h),0.);
    float a2=ro*ro*ro*ro, dd=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)), k=ro*ro/2., g=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);
    vec3 F0=mix(vec3(.04),c,me), F=F0+(1.-F0)*pow(1.-vh,5.), Fe=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.);
    vec3 o=(c*(1.-me)/3.14159*(1.-F)+min(dd*g,12.)*F)*nl*s*2.7;
    // lines left by the tool smear the window across them: bright fans on a turned face
    if(grain==1&&dot(axis,axis)>.5){ vec3 A=normalize(mat3(body)*axis), R=P-(body*vec4(mid,1.)).xyz; R-=A*dot(R,A);
      float cap=smoothstep(.7,.95,abs(dot(n,A))), x=length(R)>1e-3?abs(dot(normalize(R),normalize(L+v-A*dot(L+v,A)+1e-4))):0.;
      o+=c*cap*.42*pow(x,12.)*(1.+2.*along)*(.35+.65*s); }
    o+=room(r,ro)*Fe*(.62+.38*s)+room(n,1.)*c*(1.-me)*.85;
    return o; }
  vec3 film(vec3 c){ c*=.60; c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); c=clamp(c,0.,1.);
    return mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }
  void main(){
    if(dot(P,across)>saw) discard;
    vec3 v = normalize(at-P), n = normalize(N); bool cap=false;
    if(!gl_FrontFacing){ if(two>.5) n=-n; else if(saw<1e6){ n=across; cap=true; } else n=-n; }
    vec3 base = col.rgb; float metal = mat.x, rough = mat.y;
    if(cap && glow<.01){ metal*=.2; rough=.8; base = mix(base, vec3(.95,.55,.32), .42);
      float s = fract(dot(P,1.-across)/7.); base *= s<.16 ? .72 : 1.; }
    if(road>.5 && road<1.5){ vec2 q = vec2(P.x+go,P.y); float far = 1.-exp(-length(at-P)/14000.);
      base = vec3(.42,.43,.45)*(1.-.05*hash(floor(q/14.))*exp(-length(at-P)/2500.));
      float a = abs(q.y+1750.);
      if(a<70. && mod(q.x,6000.)<3000.) base = vec3(.93);
      if(abs(a-3450.)<60.) base = vec3(.93);
      if(a>3900.) base = mix(vec3(.50,.62,.36), vec3(.44,.57,.32), step(.5,fract(q.x/9000.)));
      metal=0.; rough=.95; base = mix(base, sky, far*far); }
    vec3 L = light, h = normalize(L+v), r = reflect(-v,n);
    float nl = max(dot(n,L),0.), nv = max(dot(n,v),.001), nh = max(dot(n,h),0.);
    float s = shadow(n)*smoothstep(0.,.1,nl);
    float a2 = pow(max(rough,.12),4.), d = nh*nh*(a2-1.)+1., spec = a2/(3.14*d*d)*.25/max(.15,nl*nv+.1);
    vec3 F0 = mix(vec3(.04), base, metal), F = F0+(1.-F0)*pow(1.-nv,5.)*(1.-rough*.8);
    vec3 amb = mix(vec3(.42,.40,.39), vec3(.66,.70,.76), n.z*.5+.5);
    vec3 c = base*(1.-metal*.85)*(amb+1.05*nl*s) + F*(studio(r,rough)*(.55+.45*s) + min(spec,6.)*nl*s*1.4);
    c = mix(c, base*1.6, glow);
    if(road>.5 && road<1.5) c = mix(c, sky, smoothstep(20000.,60000.,length(at-P)));
    c = c/(1.+max(0.,max(c.r,max(c.g,c.b))-.85)*.75);
    C = vec4(pow(c,vec3(1./1.12)), alpha);
    if(real>.5&&road<.5&&glow<.01){ vec3 q = lifelike(v,n,s); if(cap) q = q*.55+vec3(.30,.09,.03)*(fract(dot(P,1.-across)/7.)<.16?.35:.8);
      float f = pow(1.-nv,5.); C = vec4(film(q), alpha>=.999 ? 1. : clamp(alpha+.55*f+.35*max(max(q.r,q.g),q.b)*step(mat.y,.2),0.,.96)); }
    if(road>1.5) C = vec4(sky*(.78+.22*shadow(vec3(0,0,1))),1.);
    if(road>1.5&&road<2.5&&real>.5){ vec3 q=vec3(P.xy+go,1.); float px=length(fwidth(P.xy)), away=smoothstep(1.,4.,length(at-P)/max(1.,length(at-mid)));
      float a=fbm(q*.012,px*.012), b=fbm(q*.35,px*.35), sh=shadow(vec3(0,0,1)); vec3 c1=pow(sky,vec3(2.2))*(.80+.42*a)*(.90+.2*b);
      vec3 w=reflect(-v,vec3(0,0,1)); c1=c1*(.42+.58*sh)+room(w,.75)*.02; C=vec4(mix(pow(c1,vec3(1./2.2)),sky,away),1.); }
    G = alpha<.999 ? vec4(0.) : vec4(n*.5+.5, id);
    if(road>2.5) C = vec4(base,1.);
    if(road>.5) G.a = 1.; }`;
  const VD = `${COMMON}
  in vec3 p; uniform mat4 body, sun; out float Y; void main(){ vec4 w=body*vec4(p,1.); Y=w.y; gl_Position=sun*w; }`
    .replace("uniform mat4", "uniform vec3 across; uniform mat4")
    .replace("Y=w.y", "Y=dot(w.xyz,across)");
  const FD = `${COMMON}
  in float Y; uniform float saw; void main(){ if(Y>saw) discard; }`;
  const VQ = `${COMMON}
  out vec2 u; void main(){ u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(u*2.-1.,0,1); }`;
  const FQ = `${COMMON}
  in vec2 u; uniform sampler2D C,G,Z,F; uniform float back; uniform vec2 px; uniform vec2 nf; uniform float ink; out vec4 o;
  uniform float mark, nook; uniform vec3 pen; uniform vec2 wide; uniform mat3 turn;
  float lin(vec2 q){ float z=texture(Z,q).r*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); }
  vec3 spot(vec2 q, float z){ return turn*vec3((q*2.-1.)*wide*z,-z); }
  // how much of the sky the things near a point hide from it: the dark where two things meet
  float close(vec2 q, float z, vec3 n){ vec3 p=spot(q,z); float s=0.;
    for(int i=0;i<12;i++){ float a=float(i)*2.39996, r=nook*sqrt((float(i)+.5)/12.);
      vec2 w=q+vec2(cos(a),sin(a))*r/(z*wide*2.); vec3 d=spot(w,lin(w))-p; float l=length(d);
      s+=max(0.,dot(n,d)/(l+1e-3)-.12)*max(0.,1.-l/(nook*1.6)); }
    return clamp(s/12.*2.6,0.,.62); }
  void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++) c+=texture(C,u+px*(vec2(i&1,i>>1)-.5)).rgb/4.;
    vec4 g=texture(G,u); float z=lin(u), e=0.;
    for(int i=0;i<4;i++){ vec2 d = i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1); d*=px*1.25;
      vec4 h=texture(G,u+d); float y=lin(u+d);
      float jump=(y-z)/z; // the nearer thing carries the line
      e=max(e, step(.0035,abs(g.a-h.a))*step(-.0005,jump)*step(.002,g.a+h.a));
      e=max(e, smoothstep(.02,.05,jump));
      if(g.a<.997&&h.a<.997) e=max(e, .75*smoothstep(.35,.75,1.-dot(normalize(g.rgb*2.-1.+1e-4),normalize(h.rgb*2.-1.+1e-4)))); }
    if(g.a>.997) e=0.;
    if(nook>0.&&z<nf.y*.97) c*=1.-close(u,z,normalize(g.rgb*2.-1.+1e-4));
    if(back>.5){ float n=0.; for(int i=0;i<4;i++) n+=step(.999999,texture(Z,u+px*(vec2(i&1,i>>1)-.5)).r)/4.; c=mix(c,texture(F,vec2(u.x,1.-u.y)).rgb,n); }
    o=vec4(mix(c,vec3(.08,.09,.12),e*.8*ink*clamp(1.15-z/nf.y*3.,.0,1.)),1.);
    if(mark>0.&&abs(g.a-mark)>.001){ float m=0.; // a line round what is chosen, outside it
      for(int i=0;i<16;i++){ float a=float(i)*.392699; vec2 d=vec2(cos(a),sin(a))*px*(i%2==0?5.:3.);
        m+=step(abs(texture(G,u+d).a-mark),.001); }
      o.rgb=mix(o.rgb,pen,min(1.,m/3.)); } }`;

  /**
   * The graphics card may take everything back at any time (a driver that starts anew, too many other
   * pages that draw): nothing is seen then until it gives a new start, and all is set up on it again.
   */
  function make(canvas) {
    let now = start(canvas);
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault()); // that asks for it back
    canvas.addEventListener(
      "webglcontextrestored",
      () => (now = start(canvas))
    );
    return {
      gl: now.gl, // a canvas gives the same one every time
      draw: (...a) => now.draw(...a),
      drop: (mesh) => now.drop(mesh),
    };
  }
  function start(canvas) {
    const gl = canvas.getContext("webgl2", {
        antialias: false,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance",
      }),
      program = (v, f) => {
        const p = gl.createProgram();
        for (const [t, s] of [
          [gl.VERTEX_SHADER, v],
          [gl.FRAGMENT_SHADER, f],
        ]) {
          const o = gl.createShader(t);
          gl.shaderSource(o, s);
          gl.compileShader(o);
          if (!gl.getShaderParameter(o, gl.COMPILE_STATUS))
            throw new Error(gl.getShaderInfoLog(o));
          gl.attachShader(p, o);
        }
        gl.bindAttribLocation(p, 0, "p");
        gl.bindAttribLocation(p, 1, "n");
        gl.linkProgram(p);
        const u = {};
        for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--; ) {
          const name = gl.getActiveUniform(p, i).name;
          u[name] = gl.getUniformLocation(p, name);
        }
        return { p, u };
      },
      solid = program(VS, FS),
      deep = program(VD, FD),
      last = program(VQ, FQ),
      none = gl.createVertexArray();
    const store = new Map();
    function buffer(mesh) {
      let b = store.get(mesh);
      if (b) return b;
      const n = mesh.P.length,
        d = new Float32Array(n * 6);
      for (let i = 0; i < n; i++) {
        d.set(mesh.P[i], i * 6);
        d.set(mesh.N[i], i * 6 + 3);
      }
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
      for (const i of [0, 1]) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
      }
      const vbo = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
      store.set(mesh, (b = { vao, n, vbo }));
      return b;
    }
    /** a mesh that will not be drawn again */
    function drop(mesh) {
      const b = store.get(mesh);
      if (!b) return;
      gl.deleteVertexArray(b.vao);
      gl.deleteBuffer(b.vbo);
      store.delete(mesh);
    }
    // ---------------------------------------------- where it is drawn before the ink
    const SH = 2048,
      tex = (w, h, inside, format, type, filter) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, type, null);
        for (const [k, v] of [
          [gl.TEXTURE_MIN_FILTER, filter],
          [gl.TEXTURE_MAG_FILTER, filter],
          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        ])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
        return t;
      },
      depth = (w, h, f) =>
        tex(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, f);
    const shade = depth(SH, SH, gl.LINEAR);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_COMPARE_MODE,
      gl.COMPARE_REF_TO_TEXTURE
    );
    const shadeTo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadeTo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      shade,
      0
    );
    let big = null,
      behind = null, // the texture of the picture behind all
      sent;
    function size() {
      const k = 2, // drawn twice as large, then averaged
        w = canvas.width * k,
        h = canvas.height * k;
      if (big?.w === w && big.h === h) return big;
      if (big) {
        [big.C, big.G, big.Z].forEach((t) => gl.deleteTexture(t));
        gl.deleteFramebuffer(big.to);
      }
      big = {
        w,
        h,
        C: tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR),
        G: tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST),
        Z: depth(w, h, gl.NEAREST),
        to: gl.createFramebuffer(),
      };
      gl.bindFramebuffer(gl.FRAMEBUFFER, big.to);
      const on = (a, t) =>
        gl.framebufferTexture2D(gl.FRAMEBUFFER, a, gl.TEXTURE_2D, t, 0);
      on(gl.COLOR_ATTACHMENT0, big.C);
      on(gl.COLOR_ATTACHMENT1, big.G);
      on(gl.DEPTH_ATTACHMENT, big.Z);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      return big;
    }
    const mul = Kit.mat.mul,
      unit = (a) => a.map((x) => x / hypot(...a)),
      cross = (a, b) => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      ],
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      look = (at, to) => {
        const f = unit(at.map((x, i) => x - to[i])),
          s = unit(cross([0, 0, 1], f)),
          u = cross(f, s);
        return [
          s[0],
          u[0],
          f[0],
          0,
          s[1],
          u[1],
          f[1],
          0,
          s[2],
          u[2],
          f[2],
          0,
          -dot(s, at),
          -dot(u, at),
          -dot(f, at),
          1,
        ];
      };
    const CHOSEN = 246 / 255;
    const SUN = unit([0.45, 0.5, 0.95]);
    /**
     * one picture. cam: { a, e, d, to: [x, y, z], fov }, items: { mesh, m, colour, glow, alpha, saw,
     * two, road (1 asphalt, 2 only shadows, 3 paint), still }, reach: how far round `to` shadows are drawn
     */
    function draw(
      items,
      cam,
      {
        sky = [0.95, 0.94, 0.91],
        reach = 700,
        go = 0,
        ink = 1,
        light = SUN,
        across = [0, 1, 0], // the way the saw's plane faces
        real = 0, // 1: materials as they look, with their grain, in a room with a window
        nook = 0, // mm: how near things darken one another
        pen = [0.12, 0.45, 0.58],
        back = null, // a picture that is seen where nothing stands
      } = {}
    ) {
      const B = size(),
        dir = [cos(cam.a) * cos(cam.e), sin(cam.a) * cos(cam.e), sin(cam.e)],
        at = cam.to.map((x, i) => x + dir[i] * cam.d),
        near = cam.near ?? Math.max(20, cam.d * 0.04),
        far = Math.max(6000, cam.d * 14),
        t = 1 / tan((cam.fov ?? 0.62) / 2),
        asp = B.w / B.h,
        persp = [
          t / asp,
          0,
          0,
          0,
          0,
          t,
          0,
          0,
          0,
          0,
          (far + near) / (near - far),
          -1,
          0,
          0,
          (2 * far * near) / (near - far),
          0,
        ],
        eye = mul(persp, look(at, cam.to)),
        away = reach * 4,
        k = 1 / reach,
        sun = mul(
          [k, 0, 0, 0, 0, k, 0, 0, 0, 0, -1 / away, 0, 0, 0, -1, 1],
          look(
            cam.to.map((x, i) => x + light[i] * away),
            cam.to
          )
        );
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      // ------------------------------------------ the sun's view
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadeTo);
      gl.viewport(0, 0, SH, SH);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(deep.p);
      gl.uniformMatrix4fv(deep.u.sun, false, sun);
      gl.uniform3fv(deep.u.across, across);
      for (const o of items) {
        if (o.road || (o.alpha ?? 1) < 0.7) continue;
        const b = buffer(o.mesh);
        gl.uniformMatrix4fv(deep.u.body, false, o.m);
        gl.uniform1f(deep.u.saw, o.saw ?? 1e9);
        gl.bindVertexArray(b.vao);
        gl.drawArrays(gl.TRIANGLES, 0, o.count ? o.count(b.n) : b.n);
      }
      // ------------------------------------------ the view
      gl.bindFramebuffer(gl.FRAMEBUFFER, B.to);
      gl.viewport(0, 0, B.w, B.h);
      gl.clearBufferfv(gl.COLOR, 0, [...sky, 1]);
      gl.clearBufferfv(gl.COLOR, 1, [0.5, 0.5, 1, 1]);
      gl.clearBufferfv(gl.DEPTH, 0, [1]);
      gl.useProgram(solid.p);
      const u = solid.u;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, shade);
      gl.uniform1i(u.shade, 0);
      gl.uniformMatrix4fv(u.eye, false, eye);
      gl.uniformMatrix4fv(u.sun, false, sun);
      gl.uniform3fv(u.at, at);
      gl.uniform3fv(u.light, light);
      gl.uniform3fv(u.sky, sky);
      gl.uniform3fv(u.across, across);
      gl.uniform1f(u.go, go);
      gl.uniform1f(u.real, real);
      const one = (o, i) => {
        const b = buffer(o.mesh),
          c = o.colour;
        gl.uniformMatrix4fv(u.body, false, o.m);
        gl.uniform4f(u.col, c[0], c[1], c[2], 1);
        gl.uniform2f(u.mat, c[3], c[4]);
        gl.uniform1i(u.grain, o.grain ?? 0);
        gl.uniform3fv(u.axis, o.axis ?? [0, 0, 0]);
        gl.uniform3fv(u.mid, o.road ? cam.to : (o.mid ?? [0, 0, 0]));
        gl.uniform1f(u.id, o.chosen ? CHOSEN : (1 + ((i * 89) % 240)) / 255);
        gl.uniform1f(u.glow, o.glow ?? 0);
        gl.uniform1f(u.alpha, o.alpha ?? 1);
        gl.uniform1f(u.saw, o.saw ?? 1e9);
        gl.uniform1f(u.two, o.two ? 1 : 0);
        gl.uniform1f(u.road, o.road ?? 0);
        gl.bindVertexArray(b.vao);
        gl.drawArrays(gl.TRIANGLES, 0, o.count ? o.count(b.n) : b.n);
      };
      items.forEach((o, i) => (o.alpha ?? 1) >= 1 && one(o, i));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      items.forEach((o, i) => (o.alpha ?? 1) < 1 && one(o, i));
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      // ------------------------------------------ ink, and down to size
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(last.p);
      gl.bindVertexArray(none);
      [B.C, B.G, B.Z].forEach((t, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.uniform1i(last.u["CGZ"[i]], i);
      });
      gl.uniform1f(last.u.back, back ? 1 : 0);
      gl.activeTexture(gl.TEXTURE4);
      gl.uniform1i(last.u.F, 4);
      if (back) {
        behind ??= gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, behind);
        // sent again only when it is another picture
        if (back.dataset.mark !== sent) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, back); // prettier-ignore
        sent = back.dataset.mark;
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); // prettier-ignore
      } else gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(last.u.px, 1 / B.w, 1 / B.h);
      gl.uniform2f(last.u.nf, near, far);
      gl.uniform1f(last.u.ink, ink);
      gl.uniform1f(last.u.mark, items.some((o) => o.chosen) ? CHOSEN : 0);
      gl.uniform1f(last.u.nook, nook);
      gl.uniform3fv(last.u.pen, pen);
      gl.uniform2f(last.u.wide, asp / t, 1 / t);
      {
        const f = dir,
          s = unit(cross([0, 0, 1], f));
        gl.uniformMatrix3fv(last.u.turn, false, [...s, ...cross(f, s), ...f]);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      /** where a point of the scene is on the page */
      return (p) => {
        const w = [0, 1, 2, 3].map(
          (i) =>
            eye[i] * p[0] + eye[4 + i] * p[1] + eye[8 + i] * p[2] + eye[12 + i]
        );
        return w[3] > 0
          ? [
              (0.5 + (0.5 * w[0]) / w[3]) * canvas.clientWidth,
              (0.5 - (0.5 * w[1]) / w[3]) * canvas.clientHeight,
            ]
          : null;
      };
    }
    return { draw, gl, drop };
  }
  return { make };
})();

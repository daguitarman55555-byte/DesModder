"""Numerical regression for the benchmark. Requires mpmath. Not a proof."""
import mpmath as m, json
from pathlib import Path
m.mp.dps=50
R=lambda a,b:m.mpf(a)/b
pi=m.pi; l=m.log; E=m.exp; W=m.lambertw; inf=m.inf
p=list(map(m.mpf,['0.3','0.7','1.2'])); d=m.diff; results={}
def err(a,b):return abs(a-b)/max(1,abs(a),abs(b))
def rec(k,errors,kind):
    v=max(errors); results[k]={'pass':bool(v<m.mpf('1e-35')),'max_scaled_error':m.nstr(v,8),'checks':len(errors),'method':kind}; print(k,results[k]['pass'],m.nstr(v,4),flush=True)
def ant(k,f,F):rec(k,[err(d(F,x),f(x)) for x in p],'antiderivative derivative')
h=lambda x:m.asinh(x)+m.atan(x); q=lambda x:1/m.sqrt(1+x*x)+1/(1+x*x); T=lambda x:x+m.sqrt(1+x*x); L=lambda x:l(1+x*x); z=lambda x:(x-1/x)/2
a=lambda x:m.atan(E(x)); b=lambda x:m.sqrt(m.log1p(x)); c=lambda x:2+m.atan(x); s=lambda x:m.atan(m.sinh(x))
ant('A01',lambda x:q(x)*h(x)**2*m.log1p(-E(-m.atan(x))/T(x)),lambda x:h(x)**2*m.polylog(2,E(-h(x)))+2*h(x)*m.polylog(3,E(-h(x)))+2*m.polylog(4,E(-h(x))))
ant('A02',lambda x:m.sqrt(1+l(x)**2)/(x*(1+l(x)**2/4)*m.sqrt(1+l(x)**2/2)),lambda x:m.ellippi(R(3,4),m.atan(l(x)),R(1,2)))
ant('A03',lambda x:W(x)*l(x/W(x))**2*E(-l(x/W(x))**2)/(x*(1+W(x))),lambda x:m.sqrt(pi)*m.erf(W(x))/4-W(x)*E(-W(x)**2)/2)
ant('A04',lambda x:(1+x**-2)/(2*(1+z(x)**2)**2*(4+z(x)**2)),lambda x:z(x)/(6*(1+z(x)**2))+(m.atan(z(x))+m.atan(z(x)/2))/18)
ant('A05',lambda x:T(x)**R(5,3)/(m.sqrt(1+x*x)*m.sqrt(1+T(x)**5)),lambda x:R(3,5)*T(x)**R(5,3)*m.hyp2f1(R(1,2),R(1,3),R(4,3),-T(x)**5))
ant('A06',lambda x:2*x*(1+x*x)/(L(x)*(1+L(x))),lambda x:m.ei(2*L(x))-E(-2)*m.ei(2*L(x)+2))
ant('A07',lambda x:E(x)*a(x)/(1+E(2*x))*m.hyp0f1(1,-a(x)**2/4)**2,lambda x:a(x)**2*(m.besselj(0,a(x))**2+m.besselj(1,a(x))**2)/2)
ant('A08',lambda x:l(m.log1p(x))/(4*(1+x)*b(x)*(1+m.log1p(x))),lambda x:l(b(x))*m.atan(b(x))-m.im(m.polylog(2,1j*b(x))))
def a9(x):
    t=c(x); a=t/2; b=(t+1)/2; A=l(2)+(m.digamma(a)+m.digamma(b))/2; B=(m.polygamma(1,a)+m.polygamma(1,b))/4
    return 2**(t-1)*m.gamma(a)*m.gamma(b)*(A*A+B)/(m.sqrt(pi)*(1+x*x))
ant('A09',a9,lambda x:m.gamma(c(x))*m.digamma(c(x)))
ant('A10',lambda x:m.sech(x)*m.atan(m.sinh(x))**2*m.cos(m.asin(m.tanh(x))**2),lambda x:s(x)*m.sin(s(x)**2)/2-m.sqrt(pi/2)*m.fresnels(m.sqrt(2/pi)*s(x))/2)
def integral(k,f,b,v):rec(k,[err(m.quad(f,b),v)],'reduced quadrature')
integral('D01',lambda t:l(t)**2*m.log1p(-t)**2/t,[0,R(1,2),1],8*m.zeta(5)-4*m.zeta(2)*m.zeta(3))
integral('D02',lambda t:l(t)**2/m.sqrt(1-t**4),[0,R(1,2),1],m.gamma(R(1,4))**2*(pi*pi+16*m.catalan)/(64*m.sqrt(2*pi)))
integral('D03',lambda t:-l(t)**2*m.log1p(-t)/t,[0,R(1,2)],2*m.polylog(4,R(1,2))+R(7,4)*m.zeta(3)*l(2)-pi*pi*l(2)**2/12-l(2)**4/6)
integral('D04',lambda t:m.besselk(0,t)**2*l(t)**2,[0,R(1,4),1,4,inf],pi*pi/4*((m.euler+3*l(2))**2+pi*pi/3))
integral('D05',lambda t:(m.atan(3*t)-m.atan(3*t/2))/m.expm1(2*pi*t),[0,1,inf],l(m.gamma(R(1,3))/m.gamma(R(2,3)))/2+l(R(2,9))/12-R(1,6))
integral('D06',lambda t:-E(-2*t)*m.expm1(-t)*l(t)/t,[0,1,inf],(l(2)**2-l(3)**2)/2-m.euler*l(R(3,2)))
integral('D07',lambda t:l(t)**4/(1+t*t),[0,1],5*pi**5/64)
integral('D08',lambda t:E(-t*t)*l(t)**2,[0,1,inf],m.sqrt(pi)/8*((m.euler+2*l(2))**2+pi*pi/2))
integral('D09',lambda z:-l(z)**3*m.log1p(-z)/(6*z),[0,R(1,2),1],-m.zeta(5))
integral('D10',lambda t:l(t)**2/(1+t+t*t),[0,1,inf],16*pi**3/(81*m.sqrt(3)))
def ode(k,f,r,ics=(),pp=p):rec(k,[err(r(f,x),0) for x in pp]+[err(d(f,m.mpf(x),n) if n else f(m.mpf(x)),v) for x,n,v in ics],'ODE residual and prescribed conditions')
ode('O01',lambda x:W(E(1+h(x))),lambda f,x:d(f,x)-q(x)*f(x)/(1+f(x)),[(0,0,1)])
ode('O02',lambda x:E(-m.asinh(x)**2)*m.sqrt(pi/2)*m.fresnelc(m.sqrt(2/pi)*m.asinh(x)),lambda f,x:d(f,x)+2*m.asinh(x)/m.sqrt(1+x*x)*f(x)-E(-m.asinh(x)**2)*m.cos(m.asinh(x)**2)/m.sqrt(1+x*x),[(0,0,0)])
ode('O03',lambda x:1/(x*m.sqrt(1-2/m.e+2*E(-x))),lambda f,x:d(f,x)+f(x)/x-x*x*E(-x)*f(x)**3,[(1,0,1)])
ode('O04',lambda x:x+E(x*x)/(1-m.sqrt(pi)*m.erfi(x)/2),lambda f,x:d(f,x)-f(x)**2-1+x*x,[(0,0,1)],list(map(m.mpf,['-0.5','0.2','0.4'])))
def o5(x):return m.findroot(lambda y:E(x*y)+l(1+y*y)+x*x-1-l(2),1)
ode('O05',o5,lambda f,x:f(x)*E(x*f(x))+2*x+(x*E(x*f(x))+2*f(x)/(1+f(x)**2))*d(f,x),[(0,0,1)],list(map(m.mpf,['-0.04','0.02','0.08'])))
ode('O06',lambda x:2*x*m.sinh(m.asinh(R(3,2)*l(x))/3),lambda f,x:d(f,x)-f(x)/x-x*x/(x*x+f(x)**2),[(1,0,0)])
ode('O07',lambda x:x*x*l(x)**3/6,lambda f,x:x*x*d(f,x,2)-3*x*d(f,x)+4*f(x)-x*x*l(x),[(1,0,0),(1,1,0)])
rec('O08',[err(d(f,x,2)+x/(1+x*x)*d(f,x)-m.asinh(x)/(1+x*x)*f(x),0) for f in [lambda x:m.airyai(m.asinh(x)),lambda x:m.airybi(m.asinh(x))] for x in p],'both Airy bases')
errors=[]
for f in [lambda x:E(x)*m.besselj(R(1,3),l(x)),lambda x:E(x)*m.bessely(R(1,3),l(x))]:
    for x in [1+y for y in p]:
        A=(1+1/l(x))/x; B=(1-1/(9*l(x)**2))/x**2; errors.append(err(d(f,x,2)+(A-2)*d(f,x)+(1-A+B)*f(x),0))
rec('O09',errors,'both Bessel bases')
r=lambda t:1/m.sqrt(1+3*E(-2*m.atan(t))); th=lambda t:l(1+t*t); f=lambda t:r(t)*m.cos(th(t)); g=lambda t:r(t)*m.sin(th(t)); errors=[err(f(0),R(1,2)),err(g(0),0)]
for t in p:
    a=1/(1+t*t); b=2*t/(1+t*t); s=f(t)**2+g(t)**2; errors += [err(d(f,t),a*f(t)*(1-s)-b*g(t)),err(d(g,t),a*g(t)*(1-s)+b*f(t))]
rec('O10',errors,'coupled system and data')
def dx(f,x,t,n=1):return d(lambda X:f(X,t),x,n)
def dt(f,x,t,n=1):return d(lambda T:f(x,T),t,n)
def pde(k,f,r,ic=None,iv=None,bcs=(),pp=None):
    pp=pp or list(zip(p,reversed(p))); errors=[err(r(f,x,t),0) for x,t in pp]
    if ic:errors += [err(f(x,0),ic(x)) for x in p]
    if iv:errors += [err(dt(f,x,0),iv(x)) for x in p]
    for rad,bc in bcs:errors += [err(f(m.mpf(rad),x),bc(x)) for x in p]
    rec(k,errors,'PDE residual and prescribed data')
pde('P01',lambda x,t:E(-(m.asinh(x)-m.log1p(t))**2),lambda f,x,t:dt(f,x,t)+m.sqrt(1+x*x)/(1+t)*dx(f,x,t),lambda x:E(-m.asinh(x)**2))
pde('P02',lambda x,t:E(-2*t)*m.sin(x*E(-t))+x*x*(1-E(-4*t))/4,lambda f,x,t:dt(f,x,t)+x*dx(f,x,t)+2*f(x,t)-x*x,m.sin)
pde('P03',lambda x,t:W(t*E(x+x**3))/t if t else E(x+x**3),lambda f,x,t:dt(f,x,t)+f(x,t)*dx(f,x,t)/(1+3*x*x),lambda x:E(x+x**3))
def p4(x,t):
    X=m.asinh(x)
    if not t:return X**4/4
    a=2/m.sqrt(3*t)*m.sinh(m.asinh(3*m.sqrt(3*t)*X/2)/3); return a**4/4+t*a**6/2
pde('P04',p4,lambda f,x,t:dt(f,x,t)+(1+x*x)*dx(f,x,t)**2/2,lambda x:m.asinh(x)**4/4)
pde('P05',lambda x,t:E(-m.asinh(x)**2/(1+4*t))/m.sqrt(1+4*t),lambda f,x,t:dt(f,x,t)-(1+x*x)*dx(f,x,t,2)-x*dx(f,x,t),lambda x:E(-m.asinh(x)**2))
c=R(3,2)
pde('P06',lambda x,t:m.sin(l(x))*m.cos(c*t)+m.sqrt(pi)/(4*c)*(m.erf(l(x)+c*t)-m.erf(l(x)-c*t)),lambda f,x,t:dt(f,x,t,2)-c*c*(x*x*dx(f,x,t,2)+x*dx(f,x,t)),lambda x:m.sin(l(x)),lambda x:E(-l(x)**2))
lap=lambda f,r,t:dx(f,r,t,2)+dx(f,r,t)/r+dt(f,r,t,2)/r**2
pde('P07',lambda r,t:l(r)/l(2)+(r*r-16/r**2)/(-15)*m.cos(2*t)+(r**3-r**-3)/(8-R(1,8))*m.sin(3*t),lap,bcs=[(1,lambda t:m.cos(2*t)),(2,lambda t:1+m.sin(3*t))],pp=[(1+x/2,t) for x,t in zip(p,reversed(p))])
disk=[(x/2,t) for x,t in zip(p,reversed(p))]
pde('P08',lambda r,t:E(r*r)-m.e+(r**4-r*r)*m.cos(2*t)+r**3*m.cos(3*t),lambda f,r,t:lap(f,r,t)-4*(1+r*r)*E(r*r)-12*r*r*m.cos(2*t),bcs=[(1,lambda t:m.cos(3*t))],pp=disk)
pde('P09',lambda r,t:m.besselj(2,r)/m.besselj(2,1)*m.cos(2*t)+m.besselj(3,r)/m.besselj(3,1)*m.sin(3*t),lambda f,r,t:lap(f,r,t)+f(r,t),bcs=[(1,lambda t:m.cos(2*t)+m.sin(3*t))],pp=disk)
pde('P10',lambda x,t:E(-t)*m.sin(x)/(1+E(-t)*m.cos(x)/2),lambda f,x,t:dt(f,x,t)+f(x,t)*dx(f,x,t)-dx(f,x,t,2),lambda x:m.sin(x)/(1+m.cos(x)/2))
summary={'working_decimal_precision':m.mp.dps,'tolerance':'1e-35','cases':len(results),'passed':sum(v['pass'] for v in results.values()),'total_checks':sum(v['checks'] for v in results.values()),'results':results}
Path(__file__).with_name('verification_report.json').write_text(json.dumps(summary,indent=2)+'\n'); print('SUMMARY',summary['passed'],summary['cases'],summary['total_checks'],flush=True)
if summary['passed']!=summary['cases']:raise SystemExit(1)

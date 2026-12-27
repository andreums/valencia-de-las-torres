import numpy as np, json, os, sys
R=os.path.expanduser('~/Documents/valencia-de-las-torres/')
P=np.load(sys.argv[1]+'/suelo.npy')
# índice en celdas de 1 m (media)
x0,z0,W,H=-4060,3720,1170,1430
i=(P[:,0]-x0).astype(int); j=(P[:,1]-z0).astype(int); m=(i>=0)&(i<W)&(j>=0)&(j<H)
S=np.zeros((H,W)); n=np.zeros((H,W)); np.add.at(S,(j[m],i[m]),P[m,2]); np.add.at(n,(j[m],i[m]),1)
G=np.where(n>0,S/np.maximum(n,1),np.nan)
def g(x,z):
    a=int(x-x0); b=int(z-z0)
    return G[b,a] if 0<=a<W and 0<=b<H else np.nan
T=np.array(json.load(open(R+'datos/traza-arroyo.json')),float)  # trazado previo, calcado de la ortofoto
puentes=[(-3770,4365),(-3493,4236),(-3652,4350),(-3107,4272)]
M=[]
for k in range(1,len(T)):
    a,b=T[k-1,:2],T[k,:2]; L=np.linalg.norm(b-a); d=(b-a)/L; nrm=np.array([-d[1],d[0]])
    for s in np.arange(0,L,4.0): M.append((a+d*s,nrm))
M.append((T[-1,:2],M[-1][1]))
ts=np.arange(-12,12.1,0.5); out=[]
for c,nr in M:
    d=np.array([nr[1],-nr[0]])
    prof=[]
    for t in ts:
        v=[g(*(c+nr*t+d*u)) for u in (-1.5,-.75,0,.75,1.5)]
        v=[q for q in v if not np.isnan(q)]; prof.append(np.median(v) if v else np.nan)
    prof=np.array(prof); res=None
    cen=np.abs(ts)<=5.5
    if np.isfinite(prof[cen]).sum()>6:
        low=np.nanmin(prof[cen])
        ok=np.nan_to_num(prof,nan=1e9)<low+0.4
        runs=[];k=0
        while k<len(ts):
            if ok[k]:
                e=k
                while e+1<len(ts) and ok[e+1]: e+=1
                runs.append((k,e)); k=e+1
            else: k+=1
        runs=[r for r in runs if ts[r[1]]-ts[r[0]]>=2.5 and abs((ts[r[0]]+ts[r[1]])/2)<=6]
        if runs:
            a,b=min(runs,key=lambda r:abs((ts[r[0]]+ts[r[1]])/2))
            ancho=ts[b]-ts[a]+0.5; medio=(ts[a]+ts[b])/2
            fuera=lambda sl: np.nanmax(prof[sl]) if np.isfinite(prof[sl]).any() else np.nan
            izq=fuera(slice(max(0,a-6),a)); der=fuera(slice(b+1,b+7))
            fondo=np.nanmedian(prof[a:b+1]); hondo=np.nanmin([izq,der])-fondo
            if 4<=ancho<=13 and hondo>0.4: res=(medio,ancho/2,fondo,hondo)
    if res and any(np.hypot(*(c-np.array(p)))<9 for p in puentes): res=None
    out.append(res)
val=[k for k,r in enumerate(out) if r]
print('muestras',len(out),'medidas',len(val))
idx=np.arange(len(out))
def serie(col):
    v=np.interp(idx,val,[out[k][col] for k in val])
    med=np.array([np.median(v[max(0,k-3):k+4]) for k in idx])
    return np.array([med[max(0,k-1):k+2].mean() for k in idx])
off,half,fondo,hondo=(serie(c) for c in range(4))
half=np.clip(half,2,5.2)
C=np.array([c+nr*off[k] for k,(c,nr) in enumerate(M)])
print('desvío |m| mediana %.1f max %.1f · ancho %.1f-%.1f · hondo mediana %.2f (%.2f-%.2f)'%(np.median(abs(off)),abs(off).max(),2*half.min(),2*half.max(),np.median(hondo),hondo.min(),hondo.max()))
with open(R+'src/cauce.ts','w') as f:
    f.write('/** Cauce del arroyo Riscal medido sobre el suelo del LiDAR PNOA 2023 (CC-BY 4.0 scne.es): [x, z, semiancho, cota del fondo sobre la base]. */\n')
    f.write('export const TRAZA: [number, number, number, number][] = [\n')
    for k in range(len(M)): f.write(f'  [{C[k,0]:.1f}, {C[k,1]:.1f}, {half[k]:.2f}, {fondo[k]:.2f}],\n')
    f.write('];\n')
# terreno del casco desde LiDAR, sin los puntos del cauce
e=json.load(open(R+'public/datos/06139/escena.json')); t=e['terreno']; base=e['referencia']['cotaBase']
old=np.fromfile(R+'datos/terreno-06139-mdt05.bin',dtype=np.float32)
Gs=G.copy()
zz,xx=np.mgrid[0:H,0:W]; 
for k in range(len(C)):
    r=half[k]+1.0; a=int(C[k,0]-x0); b=int(C[k,1]-z0); R2=int(r)+2
    if not (R2<=a<W-R2 and R2<=b<H-R2): continue
    sy,sx=slice(b-R2,b+R2),slice(a-R2,a+R2)
    near=np.hypot(xx[sy,sx]+x0+.5-C[k,0],zz[sy,sx]+z0+.5-C[k,1])<r
    Gs[sy,sx][near]=np.nan
new=old.copy(); cambiados=0; dif=[]
for jj in range(t['alto']):
    for ii in range(t['ancho']):
        x=t['x0']+ii*t['paso']; z=t['z0']+jj*t['paso']; a=int(x-x0); b=int(z-z0); k=jj*t['ancho']+ii
        if old[k]==-9999: continue
        for r in (2,4,8,16):
            w=Gs[max(0,b-r):b+r+1, max(0,a-r):a+r+1]; v=w[np.isfinite(w)]
            if v.size>=3:
                nv=np.median(v)+base; dif.append(nv-old[k])
                # En el borde se funde con el MDT, para que case con los tramos de fuera del casco.
                borde=min(ii,jj,t['ancho']-1-ii,t['alto']-1-jj)*t['paso']; new[k]=old[k]+min(1,borde/40)*(nv-old[k]); cambiados+=1; break
new.tofile(R+'datos/terreno-06139-lidar.bin'); new.tofile(R+'public/datos/06139/terreno.bin')
dif=np.array(dif); print('nodos',cambiados,'de',(old!=-9999).sum(),'· LiDAR-MDT mediana %.2f, p5 %.2f, p95 %.2f, max %.2f'%(np.median(dif),*np.percentile(dif,[5,95]),np.abs(dif).max()))

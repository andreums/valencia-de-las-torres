import laspy,numpy as np,glob,os,sys
c=np.loadtxt(sys.argv[1]+'/ctrl.txt')
def base(E,N):
    u=(E-762000)/1000; v=(N-4255000)/1000
    return np.stack([np.ones_like(u),u,v,u*u,u*v,v*v],1)
cx=np.linalg.lstsq(base(c[:,0],c[:,1]),c[:,2],rcond=None)[0]; cz=np.linalg.lstsq(base(c[:,0],c[:,1]),c[:,3],rcond=None)[0]
print('error ajuste m', np.abs(base(c[:,0],c[:,1])@cx-c[:,2]).max(), np.abs(base(c[:,0],c[:,1])@cz-c[:,3]).max())
P=[]
for f in sorted(glob.glob(os.path.expanduser('~/Documents/valencia-de-las-torres/datos/fuentes/lidar/*.laz'))):
    l=laspy.read(f); k=np.asarray(l.classification)==2
    E=np.asarray(l.x)[k]; N=np.asarray(l.y)[k]; Y=np.asarray(l.z)[k]-346
    B=base(E,N); x=B@cx; z=B@cz
    m=(x>-4060)&(x<-2890)&(z>3720)&(z<5150)
    P.append(np.stack([x[m],z[m],Y[m]],1).astype(np.float32))
P=np.concatenate(P); np.save(sys.argv[1]+'/suelo.npy',P); print(len(P))

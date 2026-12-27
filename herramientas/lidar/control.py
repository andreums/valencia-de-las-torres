from osgeo import osr
def sr(c):
    s=osr.SpatialReference(); s.ImportFromEPSG(c); s.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER); return s
t=osr.CoordinateTransformation(sr(25829),sr(25830))
for i in range(6):
    for j in range(6):
        E=761000+i*400; N=4254000+j*400; a,b,_=t.TransformPoint(E,N); print(E,N,a-241212.5,4259265.0-b)

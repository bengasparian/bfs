import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(p):
    b=open(p,'rb').read();L=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+L]);o=20+L;BL=struct.unpack('<I',b[o:o+4])[0];bin_=b[o+8:o+8+BL];return j,bytearray(bin_)
def acc(j,bin_,i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];off=v.get('byteOffset',0)+a.get('byteOffset',0);n=NC[a['type']];dt=CT[a['componentType']]
    st=v.get('byteStride');cnt=a['count']
    if st and st!=n*np.dtype(dt).itemsize:
        out=np.zeros((cnt,n),dt)
        for k in range(cnt): out[k]=np.frombuffer(bin_,dt,n,off+k*st)
        return out
    return np.frombuffer(bin_,dt,cnt*n,off).reshape(cnt,n).copy()

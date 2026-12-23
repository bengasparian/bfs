# Opens a finished player model (assets3d/pro_*.glb, already compressed), swaps the shape of some of its parts and writes it again.
# Everything that isn't swapped (skeleton, clips, faces, the other parts) is copied across byte for byte. Runs in Blender's own Python,
# which brings the meshopt library with it, so there is nothing to install.
import json,struct,ctypes,numpy as np
from io_scene_gltf2.io.exp.meshopt import MeshoptEncoder as ENC
from io_scene_gltf2.io.imp.gltf2_io_binary_meshopt import MeshoptDecoder as DEC
EXT='EXT_meshopt_compression';CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class _D: pass
class Model:
    def __init__(s,path):
        raw=open(path,'rb').read();n=struct.unpack('<I',raw[12:16])[0];s.js=json.loads(raw[20:20+n]);s.bin=raw[28+n:];s.new={};s._d=_D();DEC.load_library(s._d);s._e={'gltf_meshopt_extension':EXT};ENC.load_library(s._e);s.tri={}
    def view(s,i):      # one block, unpacked
        v=s.js['bufferViews'][i];e=v.get('extensions',{}).get(EXT)
        if not e: o=v.get('byteOffset',0);return s.bin[o:o+v['byteLength']]
        o=e.get('byteOffset',0);src=s.bin[o:o+e['byteLength']];out=(ctypes.c_ubyte*(e['count']*e['byteStride']))();buf=(ctypes.c_ubyte*len(src)).from_buffer_copy(src);L=s._d.meshopt_decoder
        f={'ATTRIBUTES':L.decodeVertexBuffer,'TRIANGLES':L.decodeIndexBuffer,'INDICES':L.decodeIndexSequence}[e['mode']]
        if f(out,e['count'],e['byteStride'],buf,len(src)): raise RuntimeError('cannot unpack block %d'%i)
        k=e.get('filter')
        if k and k!='NONE': {'OCTAHEDRAL':L.decodeFilterOct,'QUATERNION':L.decodeFilterQuat,'EXPONENTIAL':L.decodeFilterExp}[k](out,e['count'],e['byteStride'])
        return bytes(out)
    def acc(s,i):
        a=s.js['accessors'][i];v=s.js['bufferViews'][a['bufferView']];t=np.dtype(CT[a['componentType']]);n=NC[a['type']];st=v.get('byteStride') or v.get('extensions',{}).get(EXT,{}).get('byteStride') or t.itemsize*n;st=max(st,t.itemsize*n);b=np.frombuffer(s.view(a['bufferView']),np.uint8);o=a.get('byteOffset',0)
        ix=o+np.arange(a['count'])[:,None]*st+np.arange(t.itemsize*n);x=b[ix].copy().view(t).reshape(-1,n)
        return x.astype(np.float32)/np.iinfo(t).max if a.get('normalized') else x
    def prim(s,name): return next(m for m in s.js['meshes'] if m['name']==name)['primitives'][0]
    def names(s): return [m['name'] for m in s.js['meshes']]
    def bones(s): return [s.js['nodes'][k]['name'].split(':')[-1] for k in s.js['skins'][0]['joints']]
    def part(s,name):      # points, triangles, unit normals, bone weights (one column a bone), the two numbers per point (sky, hem)
        p=s.prim(name);A=p['attributes'];P=s.acc(A['POSITION']).astype(float);F=s.acc(p['indices']).reshape(-1,3).astype(int);N=s.acc(A['NORMAL']).astype(float);J=s.acc(A['JOINTS_0']);w=s.acc(A['WEIGHTS_0']).astype(float);W=np.zeros((len(P),len(s.bones())))
        for k in range(4): np.add.at(W,(np.arange(len(P)),J[:,k].astype(int)),w[:,k])
        return P,F,N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9),W,s.acc(A['COLOR_0']).astype(float)
    def put(s,name,P,F,N,W,C):
        # triangles that sit together are stored together, points in the order they are first used: it packs far smaller and draws faster
        c=P[F].mean(1);q=((c-c.min(0))/np.ptp(c,axis=0).max()*1023).astype(np.int64);k=sum(((q[:,a]>>b)&1)<<(3*b+a) for b in range(10) for a in range(3));F=F[np.argsort(k,kind='stable')];u,first=np.unique(F.ravel(),return_index=True);o=u[np.argsort(first)];inv=np.full(len(P),-1);inv[o]=np.arange(len(o));F=inv[F];P,N,W,C=P[o],N[o],W[o],C[o]
        A=s.prim(name)['attributes'];P=np.round(P*8192)/8192;W=W.copy();W[W<.01]=0;top=np.argsort(-W,1,kind='stable')[:,:4];tw=np.take_along_axis(W,top,1);tw/=tw.sum(1,keepdims=True);t8=np.floor(tw*255).astype(int);t8[:,0]+=255-t8.sum(1);top[t8==0]=0
        s.new[A['POSITION']]=P.astype('<f4');s.new[A['JOINTS_0']]=top.astype('u1');s.new[A['WEIGHTS_0']]=t8.astype('u1');s.new[A['COLOR_0']]=np.round(np.clip(C,0,1)*255).astype('u1');s.new[A['NORMAL']]=(N/np.linalg.norm(N,axis=1,keepdims=True)).astype('<f4');s.tri[name]=F
    def _pack(s,data,stride,count,oct_=False):
        L=s._e['meshopt_encoder'];data=np.ascontiguousarray(data)
        if oct_:
            q=np.ascontiguousarray(np.hstack([data,np.ones((count,1),'<f4')]).astype('<f4'));f=np.empty(count*stride,np.uint8);L.encodeFilterOct(f.ctypes.data_as(ctypes.c_void_p),count,stride,8,q.ctypes.data_as(ctypes.c_void_p));data=f
        n=L.encodeVertexBufferBound(count,stride);b=(ctypes.c_ubyte*n)();return bytes(b[:L.encodeVertexBuffer(b,n,data.ctypes.data_as(ctypes.c_void_p),count,stride)])
    def save(s,path):
        js=json.loads(json.dumps(s.js));A=js['accessors'];V=js['bufferViews'];blob={}
        for i,x in s.new.items():
            a=A[i];v=V[a['bufferView']];e=v['extensions'][EXT]
            if sum(b.get('bufferView')==a['bufferView'] for b in A)>1: raise RuntimeError('a shared block')
            oc=e.get('filter')=='OCTAHEDRAL';blob[a['bufferView']]=s._pack(x,e['byteStride'],len(x),oc);a['count']=e['count']=len(x);v['byteLength']=len(x)*e['byteStride']
            if 'min' in a: a['min']=x.min(0).tolist();a['max']=x.max(0).tolist()
        # the triangle lists of all parts share one block: it is written again with the new ones in place
        iv={s.prim(n)['indices']:n for n in s.names()};by={}
        for i,n in iv.items(): by.setdefault(A[i]['bufferView'],[]).append(i)
        for vi,L_ in by.items():
            if not any(iv[i] in s.tri for i in L_): continue
            if any(a.get('bufferView')==vi and k not in iv for k,a in enumerate(A)): raise RuntimeError('a shared triangle block')
            out=[];n=0;L_.sort(key=lambda i:A[i].get('byteOffset',0))
            for i in L_:
                x=s.tri[iv[i]].ravel() if iv[i] in s.tri else s.acc(i).ravel();A[i]['byteOffset']=n*2;A[i]['count']=len(x);A[i].pop('min',None);A[i].pop('max',None);out.append(x);n+=len(x)
            x=np.concatenate(out).astype(np.uint32);assert x.max()<65536;blob[vi]=ENC.encode_index_buffer(x,s._e)[0];V[vi]['extensions'][EXT]['count']=n;V[vi]['byteLength']=n*2
        nb=bytearray();far=0
        for i,v in enumerate(V):
            e=v['extensions'][EXT];o=e.get('byteOffset',0);b=blob.get(i) or s.bin[o:o+e['byteLength']];nb.extend(b'\0'*(-len(nb)%4));e['byteOffset']=len(nb);e['byteLength']=len(b);nb.extend(b);far+=-far%4;v['byteOffset']=far;far+=v['byteLength']
        nb.extend(b'\0'*(-len(nb)%4));js['buffers'][0]['byteLength']=len(nb);js['buffers'][1]['byteLength']=far+(-far%4);t=json.dumps(js,separators=(',',':')).encode();t+=b' '*(-len(t)%4)
        open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(t)+len(nb))+struct.pack('<I4s',len(t),b'JSON')+t+struct.pack('<I4s',len(nb),b'BIN\0')+bytes(nb));return 28+len(t)+len(nb)

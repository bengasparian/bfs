# Run by research/skin_maps.py inside Blender: works out the shut-in and see-through places.
import bpy,sys,numpy as np
WORK=sys.argv[sys.argv.index('--')+1];D=np.load(WORK+'/body.npz');Z=np.load(WORK+'/height.npz');pos,quads,uv,HV=D['pos'],D['quads'],D['uv'],D['headuv']
sc=bpy.context.scene;sc.render.engine='CYCLES';pf=bpy.context.preferences.addons['cycles'].preferences
for kind in('OPTIX','CUDA','NONE'):
    try: pf.compute_device_type=kind
    except TypeError: continue
    pf.get_devices()
    if kind!='NONE' and any(d.type==kind for d in pf.devices):
        for d in pf.devices: d.use=d.type==kind
        sc.cycles.device='GPU';break
sc.render.bake.margin=0;sc.render.bake.use_clear=True
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
P=np.stack([pos[:,0],-pos[:,2],pos[:,1]],1)      # Blender's z is up
def make(name,sel,U):
    q=quads[sel];u,inv=np.unique(q[:,:,0],return_inverse=True);me=bpy.data.meshes.new(name);me.from_pydata(P[u].tolist(),[],inv.reshape(-1,4).tolist());l=me.uv_layers.new(name='uv');c=U[q[:,:,1]].reshape(-1,2).copy();l.data.foreach_set('uv',np.stack([c[:,0],1-c[:,1]],1).ravel().astype('f4'));me.shade_smooth();o=bpy.data.objects.new(name,me);sc.collection.objects.link(o);return o
def picture(name,w,h): return bpy.data.images.new(name,w,h,float_buffer=True,is_data=True)
def read(im): a=np.empty(im.size[0]*im.size[1]*4,'f4');im.pixels.foreach_get(a);return a.reshape(im.size[1],im.size[0],4)[::-1,:,:3]
def bake(o,w,h,kind,spp):
    m=bpy.data.materials.new('m');m.use_nodes=True;t=m.node_tree;t.nodes.clear();out=t.nodes.new('ShaderNodeOutputMaterial');to=t.nodes.new('ShaderNodeTexImage');to.image=picture(o.name+kind,w,h)
    a=t.nodes.new('ShaderNodeAmbientOcclusion');a.samples=16;a.inside=kind=='THIN';a.only_local=True;a.inputs['Distance'].default_value=.022 if a.inside else .05;e=t.nodes.new('ShaderNodeEmission');t.links.new(a.outputs['AO'],e.inputs['Color']);t.links.new(e.outputs[0],out.inputs[0])
    t.nodes.active=to;o.data.materials.clear();o.data.materials.append(m);bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;sc.cycles.samples=spp;bpy.ops.object.bake(type='EMIT');return read(to.image)
hd=make('head',Z['hsel'],HV);h,w=Z['head'].shape;np.savez(WORK+'/baked.npz',ao=bake(hd,w,h,'AO',24)[:,:,0],thin=bake(hd,w,h,'THIN',24)[:,:,0]);print('skin baked')

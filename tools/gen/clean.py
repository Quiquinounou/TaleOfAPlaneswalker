import trimesh, sys, numpy as np
for name in sys.argv[1:]:
    sc=trimesh.load(f'/tmp/gen/{name}.glb')
    for k,g in list(sc.geometry.items()):
        t=trimesh.Trimesh(vertices=g.vertices.copy(), faces=g.faces.copy(), process=False)
        t.merge_vertices(digits_vertex=4)
        labels=trimesh.graph.connected_component_labels(t.face_adjacency, node_count=len(t.faces))
        H=g.extents[1]; ymin=g.bounds[0][1]
        keep=np.zeros(len(g.faces),bool); info=[]
        for L in np.unique(labels):
            idx=np.where(labels==L)[0]
            v=g.vertices[g.faces[idx].ravel()]
            e=v.max(0)-v.min(0)
            flat = e[1] < H*0.04 and v[:,1].min() < ymin + H*0.06 and max(e[0],e[2]) > H*0.2
            big = len(idx) > len(g.faces)*0.004
            if big and not flat: keep[idx]=True
            if len(idx)>len(g.faces)*0.004: info.append((len(idx), round(float(e[1]/H),2), 'FLAT' if flat else ''))
        print(name, 'components', len(np.unique(labels)), sorted(info,reverse=True)[:8])
        g.update_faces(keep); g.remove_unreferenced_vertices()
    sc.export(f'/tmp/gen/{name}_clean.glb')

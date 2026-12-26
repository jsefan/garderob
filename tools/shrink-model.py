# Сжимает веса модели ONNX, при загрузке они снова становятся float32, скорость не меняется.
# uv run --no-project --with onnx --with numpy python tools/shrink-model.py вход.onnx выход.onnx int8
import sys, numpy as np, onnx
from onnx import numpy_helper as nh, helper as h, TensorProto as T
src, dst, how = sys.argv[1:4]; m = onnx.load(src); g = m.graph; keep = []; new = []; n = 0
uses = {}
for nd in g.node:
    for k, i in enumerate(nd.input): uses.setdefault(i, []).append((nd.op_type, k))
for t in list(g.initializer):
    a = nh.to_array(t)
    if a.dtype != np.float32 or a.size < 1024: keep.append(t); continue
    n += 1; name = t.name
    if how == "fp16":
        keep.append(nh.from_array(np.clip(a, -65000, 65000).astype(np.float16), name + "_h")); new.append(h.make_node("Cast", [name + "_h"], [name], to=T.FLOAT)); continue
    ops = {u[0] for u in uses.get(name, [])}; ax = 0 if ops <= {"Conv"} else a.ndim - 1
    if ops & {"ConvTranspose"}: ax = 1
    red = tuple(i for i in range(a.ndim) if i != ax); s = np.maximum(np.abs(a).max(axis=red), 1e-8).astype(np.float32) / 127
    sh = [1] * a.ndim; sh[ax] = -1; q = np.clip(np.round(a / s.reshape(sh)), -127, 127).astype(np.int8)
    # Cast+Mul вместо DequantizeLinear: сворачивается в обычные веса при загрузке
    keep += [nh.from_array(q, name + "_q"), nh.from_array(s.reshape(sh), name + "_s")]
    new += [h.make_node("Cast", [name + "_q"], [name + "_f"], to=T.FLOAT), h.make_node("Mul", [name + "_f", name + "_s"], [name])]
rest = []
for nd in list(g.node):
    a = next((x for x in nd.attribute if x.name == "value"), None) if nd.op_type == "Constant" else None
    v = nh.to_array(a.t) if a is not None else None
    if v is not None and v.dtype == np.float32 and v.size >= 1024:
        o = nd.output[0]; n += 1; keep.append(nh.from_array(v.astype(np.float16), o + "_h")); new.append(h.make_node("Cast", [o + "_h"], [o], to=T.FLOAT))
    else: rest.append(nd)
del g.initializer[:]; g.initializer.extend(keep); old = rest; del g.node[:]; g.node.extend(new + old)
onnx.checker.check_model(m); onnx.save(m, dst); print(dst, n, "tensors", round(len(m.SerializeToString()) / 1e6, 1), "MB")

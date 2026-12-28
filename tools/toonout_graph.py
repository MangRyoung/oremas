"""배경 지우기 「정밀」 모델(ToonOut)의 작은 설계도를 만든다 (2026-12-28).

원본 onnx(492MB)는 저장소에 못 넣고, 그대로는 브라우저 그래픽카드(WebGPU)가 못 여는 자리가 있다(한 번에 49개를 합치는 Concat).
그래서 가중치는 허깅페이스 원본 파일의 자리(offset)만 가리키고, 그래프만 고쳐 gzip 으로 묶는다. js/cut_core.js 의 MODELS.fine 이 둘을 같이 연다.

쓰는 법:  pip install onnx
          python tools/toonout_graph.py birefnet-toonout-fp16.onnx dl/toonout-graph.onnx.gz
원본의 판(cut_core.js 의 resolve/<커밋>)을 바꾸면 이것도 새로 만든다.
"""

import gzip
import sys

import onnx
from onnx import helper

CAP = 6  # 셰이더 하나가 읽는 칸은 8개까지라 넉넉히 6개씩
SMALL = 256  # 이보다 작은 값은 설계도에 그대로 둔다
WEIGHTS = 'weights.bin'  # cut_core.js 일꾼의 externalData 이름과 같아야 한다


def constants_to_initializers(graph):
    """큰 Constant 도 가중치처럼 원본 파일을 가리키게 초기값으로 옮긴다."""
    keep = []
    for node in graph.node:
        value = node.attribute[0] if node.op_type == 'Constant' else None
        if value is not None and value.name == 'value' and len(value.t.raw_data) >= SMALL:
            tensor = graph.initializer.add()
            tensor.CopyFrom(value.t)
            tensor.name = node.output[0]
        else:
            keep.append(node)
    del graph.node[:]
    graph.node.extend(keep)


def point_to_file(graph, raw):
    """초기값의 내용을 비우고 원본 파일 속 자리를 적는다."""
    at = 0
    for tensor in graph.initializer:
        data = tensor.raw_data
        if len(data) < SMALL:
            continue
        found = raw.find(data, at)
        if found < 0:
            found = raw.find(data)
        if found < 0:
            raise SystemExit(f'{tensor.name} 을 원본에서 못 찾았다')
        at = found + len(data)
        tensor.ClearField('raw_data')
        tensor.data_location = onnx.TensorProto.EXTERNAL
        for key, value in (('location', WEIGHTS), ('offset', found), ('length', len(data))):
            entry = tensor.external_data.add()
            entry.key = key
            entry.value = str(value)


def split_concats(graph):
    """입력이 많은 Concat 을 CAP 개씩 여러 단으로 나눈다."""
    out = []
    for node in graph.node:
        if node.op_type != 'Concat' or len(node.input) <= CAP:
            out.append(node)
            continue
        axis = next(a.i for a in node.attribute if a.name == 'axis')
        parts = list(node.input)
        level = 0
        while len(parts) > CAP:
            merged = []
            for i in range(0, len(parts), CAP):
                group = parts[i : i + CAP]
                if len(group) == 1:
                    merged.append(group[0])
                    continue
                name = f'{node.output[0]}__c{level}_{i}'
                out.append(helper.make_node('Concat', group, [name], name=name, axis=axis))
                merged.append(name)
            parts = merged
            level += 1
        out.append(helper.make_node('Concat', parts, list(node.output), name=node.name, axis=axis))
    del graph.node[:]
    graph.node.extend(out)


def main(source, target):
    model = onnx.load(source)
    with open(source, 'rb') as f:
        raw = f.read()
    constants_to_initializers(model.graph)
    point_to_file(model.graph, raw)
    split_concats(model.graph)
    with open(target, 'wb') as f:
        f.write(gzip.compress(model.SerializeToString(), 9, mtime=0))


if __name__ == '__main__':
    main(*sys.argv[1:3])

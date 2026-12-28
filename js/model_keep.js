/* 12-28 망령 「정밀 모델을 업로더 킬 때 마다 받는 모양인데 걍 연동된 폴더 어딘가에 넣어서 한번에 찾게 하지?」 · 「AI 모델을 받지 못했어요 (HTTP 502)」:
   배경 지우기 모델 파일을 한 번만 받게 하는 곳. 찾는 차례는 ① 이 브라우저의 보관함 ② PC 도우미 폴더의 「모델」(OM_DBXHELP) ③ 받는 곳(허깅페이스).
   받다가 끊기면 받은 데서 이어 받고(Range), 조각마다 바로 보관해서 창을 닫았다 열어도 이어진다. 다 받으면 도우미 폴더에도 한 벌 넣는다.
   화면을 모른다 — 알림은 받은 ui.say(글) · ui.prog(0~1) 로만. 포트레이트 따기(js/cut_core.js)가 쓰고, 업로더 화면에도 같이 들어간다(tools/uploader_sync.js). */
window.OM_MODELKEEP = (() => {
  const SHELF = 'bg-models'; // 조각 보관함(브라우저의 사이트 전용 폴더)
  const OLD = 'bg-models-v1'; // 12-28 전의 보관함(Cache Storage). 받아 둔 것은 그대로 쓰고, 조각 보관함을 못 쓰는 브라우저도 여기에 둔다
  const DONE = 'ok'; // 다 받았다는 표시 파일 — 전체 크기를 적는다
  const PIECE = 16 << 20;
  const WAITS = [1000, 2000, 4000, 8000, 8000]; // 끊겼을 때 다시 잇기까지 쉬는 시간. 이만큼 이어서 못 받으면 그만둔다
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // 잠깐 기다리면 풀리는 거절인가(서버 쪽 오류 · 너무 잦다는 거절)
  const again = status => status >= 500 || [408, 425, 429].includes(status);
  /* 보관할 때의 파일 이름: 주소의 판(커밋 앞 8자)과 파일 이름 — 판이 바뀌면 다른 파일로 본다 */
  const nameOf = url =>
    url
      .replace(/^.*\/resolve\//, '')
      .replace(/[^\w.-]+/g, '_')
      .replace(/^([0-9a-f]{8})[0-9a-f]{32}_/, '$1_');

  async function shelf(name, create) {
    try {
      if (!('createWritable' in FileSystemFileHandle.prototype)) return null;
      const root = await navigator.storage.getDirectory();
      const top = await root.getDirectoryHandle(SHELF, { create });
      return await top.getDirectoryHandle(name, { create });
    } catch {
      return null;
    }
  }
  /* 보관함 폴더에 든 조각들(차례대로) · 받은 크기 · 다 받았는가 */
  async function pieces(dir) {
    const files = [];
    let total = -1;
    for await (const h of dir.values()) {
      if (h.kind !== 'file') continue;
      const f = await h.getFile();
      if (h.name === DONE) total = +(await f.text());
      else files.push(f);
    }
    files.sort((a, b) => (a.name < b.name ? -1 : 1));
    const got = files.reduce((n, f) => n + f.size, 0);
    return { files, got, done: total >= 0 && total === got };
  }
  async function writeFile(dir, name, body) {
    const h = await dir.getFileHandle(name, { create: true });
    const w = await h.createWritable();
    await w.write(body);
    await w.close();
  }

  /* 받는 것을 담는 그릇. 보관함 폴더가 있으면 조각이 찰 때마다 파일로 내려 두고(kept), 없거나 쓰다 막히면 그때부터는 메모리에만 든다 */
  async function makeSink(dir) {
    const had = dir ? await pieces(dir) : { files: [], got: 0 };
    let seq = had.files.length ? +had.files[had.files.length - 1].name + 1 : 0;
    let held = [];
    let heldSize = 0;
    const sink = {
      got: had.got,
      kept: !!dir,
      async add(part) {
        held.push(part);
        heldSize += part.length;
        sink.got += part.length;
        if (heldSize >= PIECE) await sink.flush();
      },
      async flush() {
        if (!sink.kept || !heldSize) return;
        try {
          await writeFile(dir, String(seq++).padStart(5, '0'), new Blob(held));
        } catch (e) {
          console.warn('모델 조각을 보관하지 못했다 — 이번에는 메모리로만', e);
          sink.kept = false;
          return;
        }
        held = [];
        heldSize = 0;
      },
      async clear() {
        if (dir) for (const f of (await pieces(dir)).files) await dir.removeEntry(f.name);
        held = [];
        heldSize = 0;
        seq = 0;
        sink.got = 0;
      },
      async finish() {
        await sink.flush();
        const files = dir ? (await pieces(dir)).files : [];
        if (sink.kept) await writeFile(dir, DONE, String(sink.got)).catch(() => (sink.kept = false));
        return new Blob([...files, ...held]);
      }
    };
    return sink;
  }

  /* 받는 곳에서 그릇으로. 끊기거나 서버가 잠깐 거절하면 받은 데서 이어 받는다. note(받은 크기, 전체, 덧말) */
  async function pull(m, sink, note) {
    let fails = 0;
    for (;;) {
      const before = sink.got;
      let why = '인터넷 연결을 확인해 주세요';
      try {
        const r = await fetch(m.url, sink.got ? { headers: { Range: `bytes=${sink.got}-` } } : undefined);
        if (r.status === 416 && sink.got) return; // 이미 끝까지 받아 둔 것
        if (!r.ok) {
          why = 'HTTP ' + r.status;
          if (!again(r.status)) throw Object.assign(new Error(`AI 모델을 받지 못했어요 (${why}).`), { stop: true });
          throw new Error(why);
        }
        if (sink.got && r.status === 200) await sink.clear(); // 서버가 이어 받기를 안 받아 줬다 → 처음부터
        const size = +r.headers.get('content-length');
        const total = size ? sink.got + size : 0;
        const rd = r.body.getReader();
        why = '받다가 끊겼어요';
        for (;;) {
          const { done, value } = await rd.read();
          if (done) break;
          await sink.add(value);
          note(sink.got, total || m.size);
        }
        if (!total || sink.got >= total) return;
      } catch (e) {
        if (e.stop) throw e;
      }
      await sink.flush();
      fails = sink.got > before ? 1 : fails + 1;
      if (fails > WAITS.length) {
        const left = sink.kept && sink.got ? ' 받은 데까지는 남겨 뒀으니 다시 누르면 이어서 받아요.' : '';
        throw new Error(`AI 모델을 받지 못했어요 (${why}).` + left);
      }
      note(sink.got, m.size, `끊겨서 다시 잇는 중 ${fails}/${WAITS.length}`);
      await wait(WAITS[fails - 1]);
    }
  }

  /* 이 브라우저에 다 받아 둔 모델(Blob). 없으면 null */
  async function stored(m) {
    try {
      const hit = await (await caches.open(OLD)).match(m.url);
      if (hit) return await hit.blob();
    } catch {}
    try {
      const dir = await shelf(nameOf(m.url), false);
      const had = dir && (await pieces(dir));
      return had && had.done ? new Blob(had.files) : null;
    } catch {
      return null;
    }
  }
  async function download(m, ui) {
    const sink = await makeSink(await shelf(nameOf(m.url), true));
    const note = (got, total, extra) => {
      ui.prog(Math.min(1, got / total));
      ui.say(`「${m.label}」 모델 받는 중… ${Math.round(got / 1e6)} / ${Math.round(total / 1e6)}MB (${extra || '처음 한 번만'})`);
    };
    if (sink.got) note(sink.got, m.size, '지난번에 받은 데서 이어서');
    await pull(m, sink, note);
    const blob = await sink.finish();
    if (sink.kept) {
      if (navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } else {
      try {
        await (await caches.open(OLD)).put(m.url, new Response(blob, { headers: { 'content-type': 'application/octet-stream' } }));
      } catch (e) {
        console.warn('모델을 이 브라우저에 보관하지 못했다 — 다음에 다시 받는다', e);
      }
    }
    return blob;
  }
  // 창 둘이 같은 모델을 한꺼번에 받지 않게: 먼저 온 창이 다 받으면 뒤의 창은 보관함에서 꺼낸다
  const alone = (name, fn) => (navigator.locks ? navigator.locks.request('bg-model:' + name, fn) : fn());

  /* 모델 파일 내용(Uint8Array). m = { url, size(어림), label } · ui = { say(글), prog(0~1 · -1 = 모름) } */
  async function bytes(m, ui) {
    const name = nameOf(m.url);
    const help = window.OM_DBXHELP;
    let blob = await stored(m);
    if (!blob && help) {
      const r = await help.model(name);
      if (r) {
        ui.say(`「${m.label}」 모델을 PC 의 모델 폴더에서 여는 중…`);
        ui.prog(-1);
        try {
          return new Uint8Array(await r.arrayBuffer());
        } catch {}
      }
    }
    if (!blob) blob = await alone(name, async () => (await stored(m)) || download(m, ui));
    if (help) help.keepModel(name, blob);
    return new Uint8Array(await blob.arrayBuffer());
  }

  /* 작은 덧파일(모델 설계도 등): 새것을 먼저 받고, 못 받으면 지난번에 받아 둔 것으로 → Response */
  async function small(url) {
    const cache = await caches.open(OLD).catch(() => null);
    let why = '';
    for (let i = 0; i < 3; i++) {
      const r = await fetch(url).catch(() => null);
      if (r && r.ok) {
        if (cache) cache.put(url, r.clone()).catch(() => {});
        return r;
      }
      why = r ? 'HTTP ' + r.status : '인터넷 연결을 확인해 주세요';
      if (r && !again(r.status)) break;
      await wait(WAITS[i]);
    }
    const hit = cache && (await cache.match(url));
    if (hit) return hit;
    throw new Error(`AI 모델을 받지 못했어요 (${why}).`);
  }

  return { bytes, small, nameOf };
})();

/* 12-22 망령 「3묶음도 해둬」(곡 음량 비슷하게 맞추기 · 앞뒤 자르기): 곡 하나를 내려받아 들리는 크기와 파형을 잰다.
   OM_LOUD.read(주소) → { l: 들리는 크기(LUFS, 못 재면 null), sec: 길이, peaks: 파형(0~1 · PEAKS 칸) }. 같은 주소는 한 번만 받는다.
   재는 법은 방송용 기준 ITU-R BS.1770(K 가중 + 두 번의 문턱) — 빠르게 재려고 22kHz 로 줄여서 본다(ffmpeg 의 ebur128 과 1dB 안쪽). */
window.OM_LOUD = (() => {
  const RATE = 22050;
  const PEAKS = 600;
  const MAX_BYTES = 60 * 1024 * 1024; /* 한 시간짜리 모음 같은 것은 풀면 메모리를 너무 먹는다 */
  const BLOCK = 0.4;
  const STEP = 0.1;
  const FLOOR = -70;
  const REL = -10;
  const cache = new Map();

  /* BS.1770 의 두 필터(높은음 올리기 · 낮은음 깎기)를 이 표본 속도에 맞춰 만든다 */
  function shelf() {
    const K = Math.tan((Math.PI * 1681.974450955533) / RATE);
    const Q = 0.7071752369554196;
    const Vh = Math.pow(10, 3.999843853973347 / 20);
    const Vb = Math.pow(Vh, 0.4996667741545416);
    const a0 = 1 + K / Q + K * K;
    return [
      (Vh + (Vb * K) / Q + K * K) / a0,
      (2 * (K * K - Vh)) / a0,
      (Vh - (Vb * K) / Q + K * K) / a0,
      (2 * (K * K - 1)) / a0,
      (1 - K / Q + K * K) / a0
    ];
  }
  function lowCut() {
    const K = Math.tan((Math.PI * 38.13547087602444) / RATE);
    const Q = 0.5003270373238773;
    const a0 = 1 + K / Q + K * K;
    return [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  }
  /* 한 채널의 0.1초 칸마다 제곱합 */
  function energy(data, hop) {
    const [p, q] = [shelf(), lowCut()];
    const out = new Float64Array(Math.floor(data.length / hop));
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0,
      z1 = 0,
      z2 = 0;
    for (let i = 0; i < out.length * hop; i++) {
      const x = data[i];
      const y = p[0] * x + p[1] * x1 + p[2] * x2 - p[3] * y1 - p[4] * y2;
      const z = q[0] * y + q[1] * y1 + q[2] * y2 - q[3] * z1 - q[4] * z2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      z2 = z1;
      z1 = z;
      out[(i / hop) | 0] += z * z;
    }
    return out;
  }
  const toDb = power => -0.691 + 10 * Math.log10(power);
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  function loudness(buf) {
    const hop = Math.round(RATE * STEP);
    const per = Math.round(BLOCK / STEP);
    const hops = [];
    for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) energy(buf.getChannelData(c), hop).forEach((e, i) => (hops[i] = (hops[i] || 0) + e));
    const blocks = [];
    for (let i = 0; i + per <= hops.length; i++) blocks.push(mean(hops.slice(i, i + per)) / hop);
    const loud = blocks.filter(b => toDb(b) > FLOOR);
    if (!loud.length) return null;
    const gate = toDb(mean(loud)) + REL;
    return Math.round(toDb(mean(loud.filter(b => toDb(b) > gate))) * 10) / 10;
  }
  function peaksOf(buf) {
    const d = buf.getChannelData(0);
    const w = d.length / PEAKS;
    const out = [];
    for (let i = 0; i < PEAKS; i++) {
      let m = 0;
      for (let j = Math.floor(i * w); j < (i + 1) * w; j += 4) m = Math.max(m, Math.abs(d[j]));
      out.push(Math.round(Math.min(1, m) * 100) / 100);
    }
    return out;
  }
  async function measure(url) {
    const stop = new AbortController();
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw new Error('곡을 받지 못했어요 (' + r.status + ')');
    if (+r.headers.get('content-length') > MAX_BYTES) stop.abort(); /* 다 받고 나서 버리지 않게 */
    if (stop.signal.aborted) throw new Error('곡이 너무 커서 재지 않았어요');
    const bytes = await r.arrayBuffer();
    if (bytes.byteLength > MAX_BYTES) throw new Error('곡이 너무 커서 재지 않았어요');
    const buf = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes);
    return { l: loudness(buf), sec: buf.duration, peaks: peaksOf(buf) };
  }
  function read(url) {
    if (!cache.has(url)) {
      const job = measure(url);
      cache.set(url, job);
      job.catch(() => cache.delete(url));
    }
    return cache.get(url);
  }
  return { read };
})();

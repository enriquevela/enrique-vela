// The network of notes: 1,324 connected notes, 3,400 links. Real data, no names.
// Each area is a slice of the disc; the more links a note has, the closer it sits to the centre.

export const AREAS = ['Studies & Club', 'Knowledge', 'Projects', 'Archive', 'Completed work', 'System'];

export async function load(url) {
  const { n, d, e } = await (await fetch(url)).json();
  const total = d.length;
  const x = new Float32Array(total);
  const y = new Float32Array(total);
  const area = new Uint8Array(total);
  let from = 0;
  let a0 = -Math.PI / 2;
  const gap = 0.022;
  n.forEach((count, a) => {
    const span = (count / total) * Math.PI * 2;
    const order = Array.from({ length: count }, (_, i) => from + i).sort((p, q) => d[q] - d[p]);
    order.forEach((id, k) => {
      const r = 0.1 + 0.9 * Math.sqrt((k + 0.5) / count);
      const u = (k * 0.6180339887 + a * 0.37) % 1;
      const th = a0 + gap / 2 + u * (span - gap);
      x[id] = Math.cos(th) * r;
      y[id] = Math.sin(th) * r;
      area[id] = a;
    });
    from += count;
    a0 += span;
  });
  const links = new Uint16Array(e.length);
  let p = 0;
  for (let i = 0; i < e.length; i += 2) {
    p += e[i];
    links[i] = p;
    links[i + 1] = p + e[i + 1];
  }
  return { n, d, x, y, area, links, total };
}

export const size = (d) => 0.55 + 0.42 * Math.sqrt(d);

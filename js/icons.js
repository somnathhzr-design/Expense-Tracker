// Lucide icons (ISC license, see vendor/lucide-LICENSE.txt). Each entry lists [tag, attributes].
const SHAPES = {
  'house': [["path", {"d": "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"}], ["path", {"d": "M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"}]],
  'shopping-cart': [["path", {"d": "m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18"}], ["path", {"d": "M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25"}], ["circle", {"cx": "18", "cy": "20", "r": "2"}], ["circle", {"cx": "8", "cy": "20", "r": "2"}]],
  'smile': [["path", {"d": "M15 10V9"}], ["path", {"d": "M16.472 15a6 6 0 0 1-8.943 0"}], ["path", {"d": "M9 10V9"}], ["circle", {"cx": "12", "cy": "12", "r": "10"}]],
  'cross': [["path", {"d": "M4 9a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h4a1 1 0 0 1 1 1v4a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-4a1 1 0 0 1 1-1h4a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-4a1 1 0 0 1-1-1V4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4a1 1 0 0 1-1 1z"}]],
  'car': [["path", {"d": "M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"}], ["circle", {"cx": "7", "cy": "17", "r": "2"}], ["path", {"d": "M9 17h6"}], ["circle", {"cx": "17", "cy": "17", "r": "2"}]],
  'utensils': [["path", {"d": "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"}], ["path", {"d": "M7 2v20"}], ["path", {"d": "M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2zm0 0v7"}]],
  'layers': [["path", {"d": "M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"}], ["path", {"d": "M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"}], ["path", {"d": "M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"}]],
  'circle-plus': [["circle", {"cx": "12", "cy": "12", "r": "10"}], ["path", {"d": "M8 12h8"}], ["path", {"d": "M12 8v8"}]],
  'chart-pie': [["path", {"d": "M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z"}], ["path", {"d": "M21.21 15.89A10 10 0 1 1 8 2.83"}]],
  'sliders-horizontal': [["path", {"d": "M10 5H3"}], ["path", {"d": "M12 19H3"}], ["path", {"d": "M14 3v4"}], ["path", {"d": "M16 17v4"}], ["path", {"d": "M21 12h-9"}], ["path", {"d": "M21 19h-5"}], ["path", {"d": "M21 5h-7"}], ["path", {"d": "M8 10v4"}], ["path", {"d": "M8 12H3"}]],
  'archive': [["rect", {"width": "20", "height": "5", "x": "2", "y": "3", "rx": "1"}], ["path", {"d": "M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"}], ["path", {"d": "M10 12h4"}]],
  'banknote': [["rect", {"width": "20", "height": "12", "x": "2", "y": "6", "rx": "2"}], ["circle", {"cx": "12", "cy": "12", "r": "2"}], ["path", {"d": "M6 12h.01M18 12h.01"}]],
};

const NS = 'http://www.w3.org/2000/svg';

export function icon(name, size) {
  const svg = document.createElementNS(NS, 'svg');
  const attrs = {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  };
  for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
  for (const [tag, shape] of SHAPES[name] ?? SHAPES.layers) {
    const part = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(shape)) part.setAttribute(k, v);
    svg.append(part);
  }
  return svg;
}

// Normalized timing functions, independently implemented from standard easing families.
// Naming and visual reference: https://easings.net/zh-cn
const pi = Math.PI;
const clamp = x => Math.min(1, Math.max(0, x));
const reverse = fn => x => 1 - fn(1 - x);
const mirror = fn => x => x < .5 ? fn(2*x)/2 : 1 - fn(2-2*x)/2;
const back = tension => x => x*x*((1+tension)*x-tension);
const elastic = period => x => 2**(10*(x-1))*Math.cos(2*pi*(1-x)/period);
function rebound(x) {
  // Each successive arc lasts half as long and rises one quarter as high.
  if (x < 4/11) return (11*x/4)**2;
  for (const span of [4,2,1]) {
    const center = 1 - (1.5*span-1)/11;
    if (x <= center + span/22) return 1 - (span/8)**2 + ((x-center)*11/4)**2;
  }
  return 1;
}
const families = {
  Sine: x => 1 - Math.cos(pi*x/2),
  Quad: x => x*x,
  Cubic: x => x**3,
  Quart: x => x**4,
  Quint: x => x**5,
  Expo: x => 2**(10*(x-1)),
  Circ: x => 1-Math.sqrt(Math.max(0,1-x*x)),
  Back: back(1.70158),
  Elastic: elastic(.3),
  Bounce: reverse(rebound),
};
const functions = new Map([['linear', x => x]]);
for (const [name, fn] of Object.entries(families)) {
  functions.set('easeIn'+name, fn);
  functions.set('easeOut'+name, reverse(fn));
  const both = name==='Back' ? back(1.70158*1.525) : name==='Elastic' ? elastic(.45) : fn;
  functions.set('easeInOut'+name, mirror(both));
}
export const curveNames = Object.freeze([...functions.keys()]);
export const steadyNames = Object.freeze(curveNames.filter(key => !/(Bounce|Elastic|Back)$/.test(key)));
export const roles = Object.freeze({
  camera: 'easeInOutSine', travel: 'easeInOutCubic', reveal: 'easeOutCubic',
  focus: 'easeOutQuart', data: 'easeOutQuad', connect: 'easeInOutQuad',
  settle: 'easeOutSine', opacity: 'easeInOutSine', exit: 'easeInQuad',
});
export const labels = Object.freeze({
  camera:'运镜', travel:'位移', reveal:'文字揭示', focus:'重点标注', data:'数据增长',
  connect:'连线', settle:'落位', opacity:'透明度', exit:'退场',
});
export function curve(name) {
  const fn = functions.get(name);
  if (!fn) throw new RangeError('未知关键帧曲线 '+name);
  return x => {
    if (!Number.isFinite(x)) throw new TypeError('曲线进度必须是有限数');
    return x<=0 ? 0 : x>=1 ? 1 : fn(x);
  };
}
export function forAction(mode, role, fallback) {
  if (mode!=='directed' && mode?.mode!=='directed') return fallback;
  if (!Object.hasOwn(roles,role)) throw new RangeError('未知动作 '+role);
  const selected = typeof mode==='string' ? roles[role] : mode[role] ?? roles[role];
  if (!steadyNames.includes(selected)) throw new RangeError('主题动作需要单调曲线 '+selected);
  return curve(selected);
}

// Keys are absolute in one clock (seconds or frames). Each left key owns the next interval.
// Specify bounded output for a local effect such as alpha. Hold is expressed by equal keys.
export function track(keys, bounds) {
  if (!Array.isArray(keys) || keys.length<2 || keys.some(({at,value},i) =>
      !Number.isFinite(at) || !Number.isFinite(value) || (i && at<=keys[i-1].at)))
    throw new RangeError('关键帧需要有限数值和严格递增的时间');
  if (bounds!==undefined && (!Array.isArray(bounds)||bounds.length!==2||!bounds.every(Number.isFinite)||bounds[0]>bounds[1]))
    throw new RangeError('无效的输出范围');
  const points = keys.map(({at,value,easing='linear'})=>({at,value,fn:curve(easing)}));
  const limit = bounds ? v => Math.max(bounds[0],Math.min(bounds[1],v)) : v=>v;
  return time => {
    if (!Number.isFinite(time)) throw new TypeError('播放时间必须是有限数');
    if (time<=points[0].at) return limit(points[0].value);
    for (let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i];
      if (time===b.at) return limit(b.value);
      if (time<b.at) return limit(a.value + (b.value-a.value)*a.fn(clamp((time-a.at)/(b.at-a.at))));
    }
    return limit(points[points.length-1].value);
  };
}

/*
 * 抖音画质解锁 —— Loon HTTP 脚本插件（DYGear · Loon 版）
 *
 * 玩法对齐 Android 端的 DYGear Xposed 模块：
 *   · 在抖音界面上挂一个「画质」按钮，点开选 22 档（原画 4K / 4K 120fps / 8K / HDR / 2K / 1440P / 1080P …）
 *   · 选择写进接口参数（gear_name / resolution / …），并记住，换视频也生效
 *
 * 诚实说明：它不提升画质、不解锁付费内容。画质上限由视频源决定；档位不存在时服务端会自动回落。
 * 抖音接口参数会随版本变化，本脚本保留「参数探针」，可在面板日志里看到实际下发的档位。
 */

const AWS = (() => {
  const KEY = "dygear"
  const DEF = { level: "ExtremelyHigh", fake: false, btn: true, x: 20, y: 240, logs: [], hits: 0, last: "" }
  return {
    read: () => {
      let d
      try { d = JSON.parse(Keychain.get(KEY) || "{}") } catch (e) { d = {} }
      Object.keys(DEF).forEach(k => { if (d[k] === undefined) d[k] = DEF[k] })
      return d
    },
    write: d => Keychain.set(KEY, JSON.stringify(d)),
    log: (s, keep, base) => {
      const d = base || AWS.read()
      const t = new Date(), p = n => (n < 10 ? "0" + n : "" + n)
      const line = p(t.getMonth() + 1) + '-' + p(t.getDate()) + ' ' + p(t.getHours()) + ':' + p(t.getMinutes()) + ':' + p(t.getSeconds()) + '  ' + s
      if (d.logs[0] !== line) d.logs.unshift(line)
      if (!keep) d.logs = d.logs.slice(0, 80)
      AWS.write(d)
    }
  }
})()

const GEARS = [
  ["FourK", "原画 4K"], ["FourK_120F", "4K 120fps"], ["FourK_60F", "4K 60fps"], ["FourK_50F", "4K 50fps"],
  ["EightK", "8K"], ["FourK_HDR", "4K HDR"], ["UltraHigh", "2160P"], ["TwoK", "2K"], ["TwoK_60F", "2K 60fps"],
  ["TwoK_HDR", "2K HDR"], ["QuadHigh", "1440P"], ["ExtremelyHigh_120F", "1080P 120fps"],
  ["ExtremelyHigh_60F", "1080P 60fps"], ["ExtremelyHighPlus", "1080P+"], ["ExtremelyHigh", "1080P"],
  ["ExtremelyHigh_HDR", "1080P HDR"], ["SuperHigh", "720P"], ["SuperHigh_HDR", "720P HDR"],
  ["H_High", "540P"], ["High", "480P"], ["Standard", "360P"], ["Auto", "自动"]
]

// 档位 → 接口参数。只写服务端真实存在的 gear_name，其余回落到分辨率短码。
const MAP = {
  FourK: "2160", EightK: "4320", FourK_60F: "2160_60fps", FourK_50F: "2160_50fps", FourK_120F: "2160_120fps",
  FourK_HDR: "2160_hdr", TwoK_60F: "1440_60fps", TwoK_HDR: "1440_hdr", ExtremelyHigh_60F: "1080_60fps",
  ExtremelyHigh_120F: "1080_120fps", ExtremelyHigh_HDR: "1080_hdr", SuperHigh_HDR: "720_hdr",
  TwoK: "1440", QuadHigh: "1440", ExtremelyHighPlus: "1080", ExtremelyHigh: "1080", SuperHigh: "720",
  H_High: "540", High: "480", Standard: "360"
}

const GEAR_KEYS = ["gear_name", "play_gear_name", "resolution", "pitaya_quality", "video_quality", "gear_type"]
const HOST_RE = /(snssdk\.com|amemv\.com|douyin(pic|vod|cdn)\.com|douyin\.pub|douyin\.com)$/i

function setParam(url, k, v) {
  const re = new RegExp("([?&])" + k + "=[^&]*")
  if (re.test(url)) return url.replace(re, "$1" + k + "=" + encodeURIComponent(v))
  return url + (url.indexOf("?") > -1 ? "&" : "?") + k + "=" + encodeURIComponent(v)
}

/* ---------------- 验证探针（由 verify.js 写入） ---------------- */
function probeData() {
  try { return JSON.parse(Keychain.get("dygear_probe") || "{}") || {} } catch (e) { return {} }
}
function probeN() { return probeData().n || 0 }
function probeLog() {
  const l = probeData().list || []
  return l.length ? l.join("\n") : "还没有探针记录：把规则确认加上 http-response 后再刷抖音"
}

/* ---------------- 面板 HTML ---------------- */
function panel() {
  const d = AWS.read()
  const rows = GEARS.map(([k, n]) => {
    const on = k === d.level
    return `<tr><td class="${on ? 'cur' : ''}" onclick="go('/set?k=${k}')">${on ? '✓ ' : ''}${n}<span class="k">${k}</span></td></tr>`
  }).join("")
  const sw = (on, f) => `<span class="tg ${on ? 'on' : ''}" onclick="go('${f}')">${on ? '开' : '关'}</span>`
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>DYGear · 抖音画质</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0d0d0f;color:#f2f2f2;font:15px/1.45 -apple-system,"PingFang SC"}
.head{padding:18px 16px 10px;background:linear-gradient(135deg,#fe2c55,#8a2be2 70%);position:sticky;top:0;z-index:5}
.head b{font-size:19px}.head p{margin:4px 0 0;font-size:12px;opacity:.9}
h4{margin:18px 16px 8px;font-size:13px;color:#9a9a9f;font-weight:500;letter-spacing:.5px}
table{width:100%;border-collapse:collapse;background:#16161a}
td{padding:11px 16px;border-bottom:1px solid #232329;display:flex;justify-content:space-between;align-items:center}
td:active{background:#20202a}
td.cur{color:#33d17a;font-weight:600}
.k{font:12px ui-monospace;color:#6b6b74;margin-left:auto;padding-left:10px}
.sw{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:#16161a;border-bottom:1px solid #232329}
.tg{min-width:52px;text-align:center;padding:5px 10px;border-radius:999px;background:#2c2c34;color:#c9c9cf;font-size:13px}
.tg.on{background:#33d17a;color:#052;font-weight:600}
pre{margin:0;padding:12px 16px;background:#0a0a0c;color:#8d8d96;font:11px/1.6 ui-monospace;white-space:pre-wrap;max-height:240px;overflow:auto}
.foot{display:flex;gap:10px;padding:16px}
.foot a{flex:1;text-align:center;padding:10px;border-radius:10px;background:#232329;color:#f2f2f2;text-decoration:none;font-size:13px}
.note{padding:0 16px 24px;color:#6b6b74;font-size:11px;line-height:1.6}
</style></head><body>
<div class="head"><b>DYGear · 抖音画质</b><p>当前：${(GEARS.find(g => g[0] === d.level) || ['', '自定义'])[1]} → 参数 ${MAP[d.level] || 'auto'}　·　命中 ${d.hits} 次</p></div>
<h4>选择画质（原画直出）</h4>
<table>${rows}</table>
<h4>开关</h4>
<div class="sw"><span>机型伪装（iPhone 上报安卓机型）</span>${sw(d.fake, '/fake')}</div>
<div class="sw"><span>抖音内悬浮按钮</span>${sw(d.btn, '/btn')}</div>
<h4>验证探针（装了 verify.js 才有数据）</h4>
<div class="sw"><span>探针请求数</span><b id="pn">__PN__</b></div>
<pre id="probe">__PROBE__</pre>
<h4>命中日志</h4>
<pre>${d.logs.join("\n") || "暂无记录，打开抖音刷几条视频看看"}</pre>
<div class="foot"><a href="/clr" onclick="go('/clr');return false">清空日志</a><a href="/why" onclick="go('/why');return false">为什么没效果</a></div>
<div class="note">画质上限由视频源决定：作者上传时糊就是糊，任何工具都救不了。4K/8K 不保证可用，取决于源和服务端策略。本插件也不解锁任何付费内容。</div>
<script>
function go(h){location.href='http://aws.local'+h}
</script></body></html>`
}

/* ---------------- 入口 ---------------- */
function main() {
  const req = typeof $request !== "undefined" ? $request : null
  const path = req ? (req.path || (req.url || "").replace(/^https?:\/\/[^/]+/, "")) : ""
  const d = AWS.read()

  // 1) 面板请求（http://aws.local/...）
  if (req && /^\/?(set|fake|btn|clr|why|pos)/.test(path)) {
    if (path.indexOf("/set") === 0) {
      const k = (path.match(/k=([A-Za-z_0-9]+)/) || [])[1]
      if (k) { d.level = k; AWS.write(d) }
      AWS.log("手动切档 → " + k)
    } else if (path.indexOf("/fake") === 0) {
      d.fake = !d.fake; AWS.write(d); AWS.log("机型伪装 " + (d.fake ? "开" : "关"))
    } else if (path.indexOf("/btn") === 0) {
      d.btn = !d.btn; AWS.write(d); AWS.log("悬浮按钮 " + (d.btn ? "开" : "关"))
    } else if (path.indexOf("/clr") === 0) {
      d.logs = []; AWS.write(d)
    } else if (path.indexOf("/why") === 0) {
      return $done({
        body: "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>" +
          "<body style='background:#0d0d0f;color:#f2f2f2;font:14px/1.7 -apple-system;padding:20px'>" +
          "<h3>为什么可能没效果</h3>" +
          "<p>1. <b>没装证书</b>：Loon → 设置 → 证书管理 → 生成并安装，然后在 iOS 设置 → 通用 → VPN与设备管理 里信任。没装证书，抖音的 HTTPS 请求根本进不来。</p>" +
          "<p>2. <b>抖音走 QUIC/UDP 443</b>：部分版本会绕开 HTTP，可在 Loon 的 UDP 里丢掉抖音的 443。</p>" +
          "<p>3. <b>接口参数变了</b>：上面日志里如果一直显示 Auto 或命中 0 次，说明规则没匹配到抖音域名，把规则里的域名发我补上。</p>" +
          "<p>4. <b>源就没有 4K</b>：日志显示请求 2160 但画面还是糊，是视频源本身的问题，跟插件无关。</p>" +
          "<p><a style='color:#fe2c55' href='/'>返回</a></p></body>",
        headers: { "Content-Type": "text/html; charset=utf-8" }
      })
    }
    return $done({ status: "HTTP/1.1 302 Found", headers: { Location: "http://aws.local/" }, body: "" })
  }
  if (req && (path === "/" || path === "")) {
    return $done({
      body: panel().replace("__PN__", String(probeN())).replace("__PROBE__", probeLog()),
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
    })
  }

  // 2) 抖音真实请求
  const url = req.url || ""
  let host = ""
  try { host = (url.match(/^https?:\/\/([^/?#]+)/) || [])[1] || "" } catch (e) { }

  if (!HOST_RE.test(host) || /\/passport\//.test(url)) return $done({})

  const gear = MAP[d.level]
  let out = url
  if (gear) {
    GEAR_KEYS.forEach(k => { out = setParam(out, k, gear) })
    out = setParam(out, "player_gear", d.level === "Auto" ? "auto" : gear)
  }
  if (d.fake) out = setParam(out, "device_type", "SM-S9280")

  const uPath = url.replace(/^https?:\/\/[^/]+/, "") || "/"
  const isFeed = /\/aweme\/(v\d+\/feed|post|v\d+\/aweme\/post|feed)/.test(uPath)
  if (isFeed) {
    d.hits = (d.hits || 0) + 1
    AWS.log((gear ? "请求 " + gear : "Auto（不改参数）") + "  " + host, true, d)
  }
  $done({ url: out, headers: req.headers })
}

main()

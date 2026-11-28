// Loon 脚本：抖音请求验证器 —— 把每条 feed 请求的档位参数和返回的码流都记下来
// 用法：插件里加一条 http-response 规则挂它（requires-body=true）

const KEY = "dygear_probe"

function read(key, def) {
  try { const v = JSON.parse(Keychain.get(key) || ""); return v || def } catch (e) { return def }
}

const url = $request.url || ""
const q = {}
try {
  const qs = url.split("?")[1] || ""
  qs.split("&").forEach(kv => { const i = kv.indexOf("="); if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)) })
} catch (e) {}
const sent = q.gear_name || q.resolution || q.player_gear || q.video_quality || "-"
const host = ((url.match(/^https?:\/\/([^/?#]+)/) || [])[1] || "")

// 统计返回的码流（如果 Loon 拿到了响应体）
let info = ""
try {
  const b = $response.body || ""
  const gears = {}
  // 粗略扫 json 里的 "gear_name":"xxx"
  const re = /"gear_name"\s*:\s*"([^"]+)"/g
  let m
  while ((m = re.exec(b)) !== null) gears[m[1]] = (gears[m[1]] || 0) + 1
  const res = {}
  const re2 = /"(?:width|height)"\s*:\s*(\d{3,4})/g
  while ((m = re2.exec(b)) !== null) res[m[1]] = 1
  const ks = Object.keys(gears).slice(0, 6)
  info = ks.length ? ks.join(",") : "no-gear"
  const dims = Object.keys(res).slice(0, 8)
  if (dims.length) info += " | " + dims.join("x")
} catch (e) { info = "body?" }

const p = read(KEY, { n: 0, list: [] })
p.n++
const t = new Date(), z = x => (x < 10 ? "0" + x : "" + x)
p.list.unshift(z(t.getHours()) + ":" + z(t.getMinutes()) + ":" + z(t.getSeconds()) + " 发:" + sent + " 收:" + info + " " + host)
p.list = p.list.slice(0, 40)
Keychain.set(KEY, JSON.stringify(p))
$done({})

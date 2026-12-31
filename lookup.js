// Isolated extension context. No background worker or cross-origin host privilege.
const xViewsLookup = (() => {
const origin = 'https://api.fxtwitter.com/';

const recent = new Map();
async function getCount(id, signal) {
  const response = await fetch(origin+'2/status/'+id, {
    mode:'cors', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', cache:'no-store', signal
  });
  if (!response.ok) return {error:response.status === 429 ? '请求过多，请稍后重试' :
    [401,403,404].includes(response.status) ? '帖子不可用或未公开' : '服务暂不可用，请稍后重试'};
  if (!response.headers.get('content-type')?.includes('application/json') || !response.body)
    return {error:'未收到有效的帖子数据'};
  const stream = response.body.getReader(), decoder = new TextDecoder();
  let text = '', bytes = 0;
  while (true) {
    const {value, done} = await stream.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 262144) {
      await stream.cancel();
      return {error:'数据过大，已停止读取'};
    }
    text += decoder.decode(value, {stream:true});
  }
  const data = JSON.parse(text + decoder.decode());
  const post = data.status;
  if (data.code !== 200 || post?.id !== id || !Number.isSafeInteger(post.views) || post.views < 0)
    return {error:'未找到这条帖子的浏览量'};
  recent.set(id,{value:post.views, at:Date.now()});
  if (recent.size > 100) recent.delete(recent.keys().next().value);
  return {value:post.views};
}

return {
  clear: () => recent.clear(),
  async one(id, signal) {
    if (!/^\d{2,20}$/.test(id)) return {error:'帖子编号无效'};
    const now = Date.now();
    for (const [key, entry] of recent) if (now-entry.at >= 300000) recent.delete(key);
    if (recent.has(id)) return {value:recent.get(id).value, cached:true};
    try {return await getCount(id,signal)}
    catch {return {error:'查询失败，请检查网络或稍后重试'}}
  }
};
})();

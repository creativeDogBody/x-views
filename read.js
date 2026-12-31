// Runs in the page at document_start. Observe only X's own post/timeline responses.
// Never clone a Response, inspect request headers, or retain payloads.
(() => {
  'use strict';
  // Retain only numeric snapshots for this document. Replies loaded in detail
  // views should not immediately evict the returning timeline.
  const cache = new Map(), limit = 512;
  const valid = v => typeof v === 'string' && /^\d{2,20}$/.test(v);
  function numeric(v) {
    const n = typeof v === 'string' && /^\d{1,16}$/.test(v) ? Number(v) : v;
    if (Number.isSafeInteger(n) && n >= 0) return n;
  }
  function count(post,id) {
    if (!post || (post.id_str ?? post.rest_id ?? post.legacy?.id_str ?? post.id) !== id) return;
    const metric = post.views;
    if (metric?.state && metric.state !== 'EnabledWithCount') return;
    return numeric(metric?.count ?? post.viewCount ?? post.view_count ?? post.public_metrics?.impression_count ?? metric);
  }
  function capture(data) {
    if (typeof data === 'string') {
      if (data.length > 1600000 || !/view[sC_]|impression_count/.test(data)) return;
      data = JSON.parse(data);
    }
    let changed=false, remaining = 26000;
    function visit(node,depth) {
      if (!node || typeof node !== 'object' || depth>40 || --remaining<0) return;
      const id = node.rest_id ?? node.id_str ?? node.id;
      if (valid(id) && (node.__typename === 'Tweet' || node.legacy?.full_text || node.full_text || node.views?.count != null || node.public_metrics?.impression_count != null) && !node.legacy?.retweeted_status_result) {
        const n = count(node,id);
        if (n !== undefined) {
          cache.delete(id);
          cache.set(id,n);
          changed=true;
          if (cache.size > limit) cache.delete(cache.keys().next().value);
        }
      }
      for (const key in node) {
        if (remaining<0) break;
        if (/^(?:core|user_results|entities|extended_entities|media|card|author|user|video_info)$/.test(key)) continue;
        if (Object.hasOwn(node,key) && typeof node[key]==='object') visit(node[key],depth+1);
      }
    }
    visit(data,0);
    if (changed) document.dispatchEvent(new Event('xviews-ready-v2'));
  }
  const matches = url => /^https:\/\/(?:(?:api|www)\.)?x\.com\/(?:i\/api\/)?(?:graphql\/[^/?]+\/|\d(?:\.\d)?\/timelines\/)(?:Home\w*|ListLatestTweetsTimeline|TweetDetail|TweetResultByRestId|UserTweets\w*|UserMedia|SearchTimeline|Bookmarks|Likes|CommunityTweetsTimeline|ProfileTweets|TweetResultsByRestIds|ForYou\w*|Following\w*)(?:\?|$|\/)/i.test(url);
  for (const key of ['json','text']) {
    const native = Response.prototype[key];
    Response.prototype[key] = function(...args) {
      const result = Reflect.apply(native,this,args);
      if (this.ok && matches(this.url)) result.then(data=>{try{capture(data)}catch{}},()=>{});
      return result;
    };
  }
  const send = XMLHttpRequest.prototype.send;
  function receive() {
    try {
      if (this.status===200 && matches(this.responseURL) && ['','text','json'].includes(this.responseType)) capture(this.response);
    } catch {}
  }
  XMLHttpRequest.prototype.send = function(...args) {
    this.addEventListener('load',receive,{once:true});
    return Reflect.apply(send,this,args);
  };
  window.addEventListener('pagehide',e=>{if (!e.persisted) cache.clear()});
  function read(node, id) {
    if (!node) return;
    const key = Object.keys(node).find(k=>k.startsWith('__reactFiber$'));
    if (!key) return;
    const active = node[key.replace('Fiber','Props')];
    let cursor = node[key];
    if (active && cursor?.memoizedProps !== active && cursor?.alternate?.memoizedProps === active) cursor=cursor.alternate;
    for (let level=0; cursor && level<32; level++,cursor=cursor.return) {
      const p = cursor.memoizedProps;
      if (!p) continue;
      for (const post of [p.tweet,p.post,p.tweet?.result,p.post?.result,p.tweet?.tweet,p.post?.tweet,p.entry?.content?.itemContent?.tweet_results?.result,p.item?.tweet,p.item?.post,p.tweetResult?.result,p.result,p.data?.tweet,p.item,p]) {
        if (!post) continue;
        const original = post.retweeted_status ?? post.legacy?.retweeted_status_result?.result;
        const n=count(original?.tweet ?? original ?? post,id);
        if (n!==undefined) return n;
      }
    }
  }
  document.addEventListener('xviews-read-v1', event => {
    const row=event.target;
    if (!(row instanceof HTMLElement) || !row.matches('article,[data-testid="tweet"],[role="article"],[data-testid="cellInnerDiv"]')) return;
    const id=row.getAttribute('data-xviews-id');
    if (!valid(id) || ![...row.querySelectorAll('a[href*="/status/"]')].some(a=>a.pathname.split('/status/')[1]?.split('/')[0]===id)) return;
    try {
      const hit=cache.get(id);
      const bar=row.querySelector('[role="group"][aria-label],[role="group"]');
      const n=hit ?? read(bar,id) ?? read(bar?.querySelector('button'),id) ?? read(row,id);
      if (n!==undefined) row.setAttribute('data-xviews-result',String(n));
    } catch {}
  },true);
})();


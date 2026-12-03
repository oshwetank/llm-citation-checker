/*
 * aio-goto-block.mjs — a synthetic Google AI Overview block (#m-x-content), in
 * the shape measured on a live results page on 29 Nov 2026 (1.0.9): the
 * answer, product cards linked by data-pid, a citation chip (a button with
 * the source's name and "+1") with its flat pill island, and the source list
 * (<ul> of data-src-id cards) whose islands carry each source's site root.
 * Every island has the results page's extra field: TAG|||ids|[json].
 * Names, sites and URLs are invented.
 */
const enc = (v) => JSON.stringify(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/=/g, "\\u003d");
const island = (json, tag = "TgQPHd") => `<!--${tag}|||kB0Yic|${enc(json)}-->`;
const UUID = "7fe71058-369d-4d1b-a4b4-b1cb972323d6";
const fav = (site) => `https://encrypted-tbn2.gstatic.com/faviconV2?url=${site}&client=AIM&size=32&type=FAVICON`;

export function aioBlock({ chip = true, sourceList = true, extraPillRoot = true } = {}) {
  const card = (pid, name, price, shop) => `<div class="pc"><a data-pid="${pid}" href="/search?ibp=oshop&amp;prds=pid:${pid}"><!--x-->${name}<!--y--></a><div><span>${price}</span><span>${shop}&amp; more</span><span>4.3</span><span>(120)</span></div></div>`;
  const pill = chip
    ? `<span class="NMq1me"><span aria-hidden="true">&nbsp;</span><a class="PMDqCb" aria-label="Threadly · r/Kicks" href="/goto?url=CAESabc"></a><button data-icl-uuid="${UUID}" aria-label="Threadly · r/Kicks (+1)"><div><span>Threadly</span><span>·r/Kicks</span><span>&nbsp;+1</span></div></button>${island([[UUID, null, null, 0, fav("https://www.threadly.example"), "Threadly", 2, "https://www.threadly.example/r/Kicks/comments/abc/best_budget_pair/", null, "r/Kicks", null, 1, null, 0]])}`
      + (extraPillRoot ? island([[`${UUID.slice(0, -1)}7`, null, null, 0, fav("https://www.threadly.example"), "Threadly", 2, "https://www.threadly.example", null, "r/Kicks", null, 1, null, 0]]) : "")
      + `</span>`
    : "";
  const list = sourceList
    ? `<div class="lE72Gc"></div><ul class="hJYS7c">`
      + `<li class="Ioqnib"><div data-src-id="13" data-crb-el="kXllB"><a href="/goto?url=CAESabc" aria-label="Best budget pair? : r/Kicks - Threadly">Best budget pair? : r/Kicks - Threadly</a><div>Threadly · r/Kicks</div><span>Value: commenters recommend the Rivet Low for comfort.</span></div>`
      + island([["Best budget pair? : r/Kicks - Threadly", "Value: commenters recommend the Rivet Low for comfort.", fav("https://www.threadly.example"), "https://www.threadly.example", ["Threadly", "r/Kicks"], "/goto?url=CAESabc"]]) + `</li>`
      + `<li class="Ioqnib"><div data-src-id="14" data-crb-el="kXllB"><a href="/goto?url=CAESdef">Sneakers under 2000 | Stride Store</a><div>Stride Store</div><span>Filters. Price. Size.</span></div>`
      + island([["Sneakers under 2000 | Stride Store", "Filters. Price. Size.", fav("https://shop.stride.example"), "https://shop.stride.example", ["Stride Store"], "/goto?url=CAESdef"]]) + `</li>`
      + `<li class="Ioqnib"><div data-src-id="15"><a href="/goto?url=CAESghi">Google Rivet Low Sneakers For Men</a><span>Go to product viewer dialogue for this item.</span></div></li>`
      + `</ul>`
    : "";
  return `<div class="CKgc1d" data-scope-id="turn" data-aioc="abp_x"><div role="heading">AI Overview</div><div id="m-x-content" data-subtree="aimc"><div><style>.hid1{display:none}</style>`
    + `<div>Good sneakers for men under ₹2,000 include the <strong>Rivet Low</strong> and the <strong>Pacer Mesh</strong>.</div>`
    + card("111", "Rivet Low (around ₹1,289–₹1,469)", "₹1,289.00", "Rivet Shoes")
    + `<div>An all-white casual sneaker, light and comfortable for all-day wear.</div>`
    + card("222", "Pacer Mesh (around ₹1,620)", "₹1,620.00", "pacer.example")
    + `<div>A breathable mesh trainer with a soft EVA sole.</div>`
    + `<div>You can also browse discounted options at Stride Store, while users on Threadly agree that Rivet offers solid value.${pill}</div>`
    + list
    + `<div class="hid1">Hidden text that is not the answer.</div>`
    + `<div>AI can make mistakes, so double-check responses</div></div></div></div>`;
}

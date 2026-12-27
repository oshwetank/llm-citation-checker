/*
 * rawSummary.js — the fields a capture holds, for Analyze's Expert "Raw" tab
 * (moved from ui/panel.js in 1.4.1 so it can be tested). Ids, the engine's
 * own labels and refs as it sent them, and what the capture made of them.
 * Not the answer text or the stream itself (the raw download has those).
 *
 * 1.4.1, the owner's audit ("see if the data is structured properly"): the
 * tab left out the brands and their counts, the names the detector set aside
 * and why (Bright Path, "ordinary words, no proof", was nowhere to be seen),
 * a card's rating, reviews, label and picture, a page's title, and the
 * pictures themselves (a count only). An expert checking the tool's reading
 * against the answer needs each of those.
 */
const keep = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length)));

export function rawSummary(rec) {
  const ps = rec.platformSpecific || {};
  const q = (k) => ((rec.fanout && rec.fanout[k]) || []).map((x) => (typeof x === "string" ? x : x && x.query)).filter(Boolean);
  // A model that only repeats the engine ("gemini", before 1.4.1) is none.
  const model = rec.model && String(rec.model).toLowerCase() !== String(rec.platform || "").toLowerCase() ? rec.model : null;
  return {
    platform: rec.platform, model, turnUseCase: rec.turnUseCase || ps.useCase || null,
    searched: !!rec.searched, capturedAt: new Date(rec.capturedAt).toISOString(),
    transport: ps.transport || null,
    searches: { web: q("search"), shopping: q("shopping"), image: q("image") },
    referenceTypes: rec.referenceTypes || null,
    brands: (rec.brandMentions || []).map((b) => keep({
      name: b.brand, count: b.count ?? 0, firstIndex: Number.isFinite(b.firstIndex) && b.firstIndex < Number.MAX_SAFE_INTEGER ? b.firstIndex : null,
      relation: b.relation || null, tracked: b.tracked || undefined, via: b.via || null, category: b.category || null,
      names: (b.names || []).map((n) => (n && n.name) || n).filter(Boolean),
    })),
    setAside: (rec.otherNames || []).map((o) => keep({ name: o.name, as: o.type, why: o.why || null, of: o.of || null, count: o.count ?? null })),
    sources: (rec.sources || []).map((s) => keep({
      url: s.url, title: s.title || null, domain: s.domain || null, outcome: s.outcome, type: s.type || null,
      refs: (s.platformSpecific && s.platformSpecific.markerIds) || undefined,
      refType: (s.platformSpecific && s.platformSpecific.refType) || undefined,
      pipeline: (s.platformSpecific && s.platformSpecific.pipeline) || undefined,
      pubDate: (s.platformSpecific && s.platformSpecific.pubDate) || undefined,
      searching: (s.platformSpecific && s.platformSpecific.searching) || undefined,
    })),
    products: (rec.products || []).map((p) => keep({
      name: p.name, brand: p.brand || null, price: p.price || null, merchant: p.merchant || null, supplier: p.supplier || null,
      rating: p.rating ?? null, reviews: p.reviews ?? null, label: p.note || null, cite: p.cite || null,
      image: p.image || (Array.isArray(p.images) && p.images[0]) || null,
    })),
    places: (rec.places || []).map((p) => keep({ name: p.name, address: p.address || null, supplier: p.supplier || null, rating: p.rating ?? null })),
    images: (rec.images || []).map((im) => keep({ url: im.url, title: im.title || null, from: im.attribution || null, page: im.pageUrl || null })),
    cards: (ps.cards || []).map((c) => keep({ kind: c.kind, title: c.title || null, id: c.id || null })),
    ads: (rec.ads || []).map((a) => ({ advertiser: a.advertiser || null, format: a.format || null, unit: a.unit || null, placement: a.placement || null, targetDomain: a.targetDomain || null })),
    notes: ((rec._extraction && rec._extraction.notes) || []).slice(0, 20),
    conversationId: rec.conversationId || null, captureId: rec.captureId,
  };
}

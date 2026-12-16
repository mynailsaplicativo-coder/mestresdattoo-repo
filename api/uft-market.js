// UFT · API do Mercado de Cartas P2P (Arcanos da Tinta)
// Fluxo: cliente paga bruto -> converte BRL -> desconta taxa -> divide 70/30
import { hashToken, sb } from './_uft.js';

const PLATFORM_FEE_PCT = 30;
const TRANSACTION_FIXED_FEE_BRL_CENTS = 199;
const BASE_PRICE = { comum: 100, rara: 300, epica: 1000, lendaria: 5000, ultra: 10000 };

async function usdToBrl() { try { const r = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL'); const j = await r.json(); return Number(j.USDBRL.bid) || 5.0; } catch { return 5.0; } }

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET' && req.query.ping) return res.json({ on: true });
    const hash = req.query.wallet ? hashToken(req.query.wallet) : null;
    if (req.method === 'GET' && req.query.list) {
      const rarity = req.query.rarity || '';
      let q = 'uft_market_listings?status=eq.active&select=*&order=created_at.desc&limit=100';
      if (rarity) q = 'uft_market_listings?status=eq.active&rarity=eq.' + rarity + '&select=*&order=created_at.desc&limit=100';
      const listings = await sb(q); const brl = await usdToBrl();
      const enriched = (listings || []).map(function(l) {
        const grossBrlCents = Math.round((l.price_usd_cents / 100) * brl * 100);
        const netBrlCents = Math.max(0, grossBrlCents - TRANSACTION_FIXED_FEE_BRL_CENTS);
        const sellerAmountCents = Math.round(netBrlCents * 0.70);
        const platformFeeCents = netBrlCents - sellerAmountCents;
        return { ...l, price_usd: (l.price_usd_cents / 100).toFixed(2), price_brl: (grossBrlCents / 100).toFixed(2), seller_amount_usd: (sellerAmountCents / 100).toFixed(2), platform_fee_usd: (platformFeeCents / 100).toFixed(2), transaction_fee_usd: (TRANSACTION_FIXED_FEE_BRL_CENTS / 100).toFixed(2), brl_rate: brl };
      });
      return res.json({ listings: enriched, brl: brl });
    }
    if (req.method === 'GET' && req.query.price) {
      const card_key = String(req.query.card_key || ''); const rarity = String(req.query.rarity || ''); const brl = await usdToBrl();
      const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString(); let sales;
      if (card_key) sales = await sb('uft_market_sales?card_key=eq.' + card_key + '&created_at=gte.' + weekAgo + '&select=price_usd_cents&order=created_at.desc');
      else if (rarity) sales = await sb('uft_market_sales?rarity=eq.' + rarity + '&created_at=gte.' + weekAgo + '&select=price_usd_cents&order=created_at.desc');
      else sales = await sb('uft_market_sales?created_at=gte.' + weekAgo + '&select=price_usd_cents&order=created_at.desc&limit=50');
      const arr = sales || []; let suggested = BASE_PRICE[rarity] || BASE_PRICE.comum;
      if (arr.length > 0) suggested = Math.round(arr.reduce(function(s, x) { return s + x.price_usd_cents; }, 0) / arr.length);
      const grossBrlCents = Math.round((suggested / 100) * brl * 100); const netBrlCents = Math.max(0, grossBrlCents - TRANSACTION_FIXED_FEE_BRL_CENTS);
      const sellerAmountCents = Math.round(netBrlCents * 0.70); const platformFeeCents = netBrlCents - sellerAmountCents;
      return res.json({ card_key: card_key, rarity: rarity, suggested_usd_cents: suggested, suggested_usd: (suggested / 100).toFixed(2), suggested_brl: (grossBrlCents / 100).toFixed(2), seller_amount_usd: (sellerAmountCents / 100).toFixed(2), platform_fee_usd: (platformFeeCents / 100).toFixed(2), transaction_fee_usd: (TRANSACTION_FIXED_FEE_BRL_CENTS / 100).toFixed(2), platform_fee_pct: PLATFORM_FEE_PCT, brl_rate: brl, sales_count: arr.length });
    }
    if (!hash) return res.status(400).json({ error: 'Carteira invalida.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (req.method === 'POST' && body.action === 'list') {
      const ownedId = Number(body.owned_id); const priceUsdCents = Number(body.price_usd_cents);
      if (!ownedId || !priceUsdCents || priceUsdCents < 10) return res.status(400).json({ error: 'Pedido invalido.' });
      const [owned] = await sb('uft_owned?id=eq.' + ownedId + '&token_hash=eq.' + hash + '&select=id,card_key,rarity,market_listing_id');
      if (!owned) return res.status(404).json({ error: 'Carta nao encontrada ou nao sua.' });
      if (owned.market_listing_id) return res.status(409).json({ error: 'Carta ja esta a venda.' });
      const [listing] = await sb('uft_market_listings', { method: 'POST', body: JSON.stringify([{ seller_hash: hash, owned_id: ownedId, card_key: owned.card_key, rarity: owned.rarity, price_usd_cents: priceUsdCents }]) });
      if (!listing) return res.status(409).json({ error: 'Nao foi criar anuncio.' });
      await sb('uft_owned?id=eq.' + ownedId, { method: 'PATCH', body: JSON.stringify({ market_listing_id: listing.id }) });
      return res.json({ listing: listing });
    }
    if (req.method === 'POST' && body.action === 'buy') {
      const listingId = Number(body.listing_id); const buyerHash = hash;
      if (!listingId || !buyerHash) return res.status(400).json({ error: 'Pedido invalido.' });
      const [listing] = await sb('uft_market_listings?id=eq.' + listingId + '&status=eq.active&select=*');
      if (!listing) return res.status(404).json({ error: 'Anuncio nao encontrado ou ja vendido.' });
      if (listing.seller_hash === buyerHash) return res.status(409).json({ error: 'Nao pode comprar sua propria carta.' });
      const brl = await usdToBrl(); const priceUsdCents = listing.price_usd_cents;
      const grossBrlCents = Math.round((priceUsdCents / 100) * brl * 100); const netBrlCents = Math.max(0, grossBrlCents - TRANSACTION_FIXED_FEE_BRL_CENTS);
      const sellerAmountCents = Math.round(netBrlCents * 0.70); const platformFeeCents = netBrlCents - sellerAmountCents;
      await sb('uft_market_listings?id=eq.' + listingId, { method: 'PATCH', body: JSON.stringify({ status: 'sold', sold_at: new Date().toISOString() }) });
      await sb('uft_owned?id=eq.' + listing.owned_id, { method: 'PATCH', body: JSON.stringify({ token_hash: buyerHash, market_listing_id: null }) });
      await sb('uft_market_sales', { method: 'POST', body: JSON.stringify([{ card_key: listing.card_key, rarity: listing.rarity, price_usd_cents: priceUsdCents, gross_amount_cents: grossBrlCents, transaction_fee_cents: TRANSACTION_FIXED_FEE_BRL_CENTS, net_amount_cents: netBrlCents, seller_amount_cents: sellerAmountCents, platform_fee_cents: platformFeeCents, platform_fee_pct: PLATFORM_FEE_PCT, usd_to_brl: brl, seller_hash: listing.seller_hash, buyer_hash: buyerHash }]) });
      return res.json({ ok: true, listing: listing, brl: brl, price_usd_cents: priceUsdCents, gross_amount_cents: grossBrlCents, transaction_fee_cents: TRANSACTION_FIXED_FEE_BRL_CENTS, net_amount_cents: netBrlCents, seller_amount_cents: sellerAmountCents, platform_fee_cents: platformFeeCents, platform_fee_pct: PLATFORM_FEE_PCT });
    }
    return res.status(400).json({ error: 'Acao invalida.' });
  } catch (e) { return res.status(500).json({ error: 'Nao deu certo agora.', detail: String(e.message || e).slice(0, 200) }); }
}

// UFT · API do Mercado de Cartas P2P (Arcanos da Tinta)
// Endpoints: listar anúncios, preço sugerido, colocar à venda, comprar.
// Comissão da loja: 30% sobre cada venda.
import { hashToken, sb } from './_uft.js';

const PLATFORM_FEE_PCT = 30; // Mestres da Tattoo fica com 30% de cada venda
const BASE_PRICE = {
  comum: 100,
  rara: 300,
  epica: 1000,
  lendaria: 5000,
  ultra: 10000,
};

async function usdToBrl() {
  try {
    const r = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL');
    const j = await r.json();
    return Number(j.USDBRL.bid) || 5.0;
  } catch {
    return 5.0;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET' && req.query.ping) {
      return res.json({ on: true });
    }
    const hash = req.query.wallet ? hashToken(req.query.wallet) : null;
    if (req.method === 'GET' && req.query.list) {
      const rarity = req.query.rarity || '';
      let q = 'uft_market_listings?status=eq.active&select=*&order=created_at.desc&limit=100';
      if (rarity) q = 'uft_market_listings?status=eq.active&rarity=eq.' + rarity + '&select=*&order=created_at.desc&limit=100';
      const listings = await sb(q);
      const brl = await usdToBrl();
      const enriched = (listings || []).map(function(l) {
        const sellerAmount = Math.round(l.price_usd_cents * (1 - PLATFORM_FEE_PCT / 100));
        return {
          ...l,
          price_usd: (l.price_usd_cents / 100).toFixed(2),
          price_brl: ((l.price_usd_cents / 100) * brl).toFixed(2),
          seller_amount_usd: (sellerAmount / 100).toFixed(2),
          platform_fee_usd: ((l.price_usd_cents - sellerAmount) / 100).toFixed(2),
          platform_fee_pct: PLATFORM_FEE_PCT,
          brl_rate: brl,
        };
      });
      return res.json({ listings: enriched, brl: brl });
    }
    if (req.method === 'GET' && req.query.price) {
      const card_key = String(req.query.card_key || '');
      const rarity = String(req.query.rarity || '');
      const brl = await usdToBrl();
      const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
      let sales;
      if (card_key) {
        sales = await sb('uft_market_sales?card_key=eq.' + card_key + '&created_at=gte.' + weekAgo + '&select=price_usd_cents&order=created_at.desc');
      } else if (rarity) {
        sales = await sb('uft_market_sales?rarity=eq.' + rarity + '&created_at=gte.' + weekAgo + '&select=price_usd_cents&order=created_at.desc');
      } else {
        sales = await sb('uft_market_sales?created_at=gte.' + weekAgo + '&select=price_usd_cents&order=created_at.desc&limit=50');
      }
      const arr = sales || [];
      let suggested = BASE_PRICE[rarity] || BASE_PRICE.comum;
      if (arr.length > 0) {
        suggested = Math.round(arr.reduce(function(s, x) { return s + x.price_usd_cents; }, 0) / arr.length);
      }
      const sellerAmount = Math.round(suggested * (1 - PLATFORM_FEE_PCT / 100));
      return res.json({
        card_key: card_key,
        rarity: rarity,
        suggested_usd_cents: suggested,
        suggested_usd: (suggested / 100).toFixed(2),
        suggested_brl: ((suggested / 100) * brl).toFixed(2),
        seller_amount_usd: (sellerAmount / 100).toFixed(2),
        platform_fee_usd: ((suggested - sellerAmount) / 100).toFixed(2),
        platform_fee_pct: PLATFORM_FEE_PCT,
        brl_rate: brl,
        sales_count: arr.length,
      });
    }
    if (!hash) return res.status(400).json({ error: 'Carteira inválida.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (req.method === 'POST' && body.action === 'list') {
      const ownedId = Number(body.owned_id);
      const priceUsdCents = Number(body.price_usd_cents);
      if (!ownedId || !priceUsdCents || priceUsdCents < 10) {
        return res.status(400).json({ error: 'Pedido inválido.' });
      }
      const [owned] = await sb('uft_owned?id=eq.' + ownedId + '&token_hash=eq.' + hash + '&select=id,card_key,rarity,market_listing_id');
      if (!owned) return res.status(404).json({ error: 'Carta não encontrada ou não sua.' });
      if (owned.market_listing_id) return res.status(409).json({ error: 'Carta já está à venda.' });
      const [listing] = await sb('uft_market_listings', {
        method: 'POST',
        body: JSON.stringify([{
          seller_hash: hash,
          owned_id: ownedId,
          card_key: owned.card_key,
          rarity: owned.rarity,
          price_usd_cents: priceUsdCents,
        }]),
      });
      if (!listing) return res.status(409).json({ error: 'Não foi criar anúncio.' });
      await sb('uft_owned?id=eq.' + ownedId, {
        method: 'PATCH',
        body: JSON.stringify({ market_listing_id: listing.id }),
      });
      return res.json({ listing: listing });
    }
    if (req.method === 'POST' && body.action === 'buy') {
      const listingId = Number(body.listing_id);
      const buyerHash = hash;
      if (!listingId || !buyerHash) return res.status(400).json({ error: 'Pedido inválido.' });
      const [listing] = await sb('uft_market_listings?id=eq.' + listingId + '&status=eq.active&select=*');
      if (!listing) return res.status(404).json({ error: 'Anúncio não encontrado ou já vendido.' });
      if (listing.seller_hash === buyerHash) return res.status(409).json({ error: 'Não pode comprar sua própria carta.' });
      const brl = await usdToBrl();
      const priceUsdCents = listing.price_usd_cents;
      const priceBrlCents = Math.round((priceUsdCents / 100) * brl * 100);
      const sellerAmountCents = Math.round(priceUsdCents * (1 - PLATFORM_FEE_PCT / 100));
      const platformFeeCents = priceUsdCents - sellerAmountCents;
      await sb('uft_market_listings?id=eq.' + listingId, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'sold', sold_at: new Date().toISOString() }),
      });
      await sb('uft_owned?id=eq.' + listing.owned_id, {
        method: 'PATCH',
        body: JSON.stringify({ token_hash: buyerHash, market_listing_id: null }),
      });
      await sb('uft_market_sales', {
        method: 'POST',
        body: JSON.stringify([{
          card_key: listing.card_key,
          rarity: listing.rarity,
          price_usd_cents: priceUsdCents,
          price_brl_cents: priceBrlCents,
          usd_to_brl: brl,
          seller_hash: listing.seller_hash,
          buyer_hash: buyerHash,
          seller_amount_cents: sellerAmountCents,
          platform_fee_cents: platformFeeCents,
          platform_fee_pct: PLATFORM_FEE_PCT,
        }]),
      });
      return res.json({
        ok: true,
        listing: listing,
        brl: brl,
        price_usd_cents: priceUsdCents,
        price_brl_cents: priceBrlCents,
        seller_amount_cents: sellerAmountCents,
        platform_fee_cents: platformFeeCents,
        platform_fee_pct: PLATFORM_FEE_PCT,
      });
    }
    return res.status(400).json({ error: 'Ação inválida.' });
  } catch (e) {
    return res.status(500).json({ error: 'Não deu certo agora.', detail: String(e.message || e).slice(0, 200) });
  }
}

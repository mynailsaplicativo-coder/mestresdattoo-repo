// UFT · MERCADO DE CARTAS P2P (Arcanos da Tinta)
// Fluxo: cliente paga bruto -> converte BRL -> desconta taxa -> divide 70/30
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { DECK } from './uftDeck';

const RAR_LABEL = { comum: 'Comum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária', ultra: 'Ultra' };
const RAR_COLOR = { comum: '#38e1ff', rara: '#c77dff', epica: '#c77dff', lendaria: '#ffd54a', ultra: '#fff' };
const PLATFORM_FEE_PCT = 30;
const TRANSACTION_FIXED_FEE_BRL_CENTS = 199;

function walletToken() { try { let t = localStorage.getItem('uft_wallet'); if (!t) { t = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, ''); localStorage.setItem('uft_wallet', t); } return t; } catch { return ''; } }
function fmtUsd(cents) { return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' }); }
function fmtBrl(cents, rate) { return ((cents / 100) * (rate || 5)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }

async function marketApi(q, body) {
  const r = await fetch('/api/uft-market' + (q || ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wallet: walletToken(), ...body }) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'Não deu certo.'); e.status = r.status; e.data = j; throw e; }
  return j;
}

export function UFTMarket({ Header }) {
  const [listings, setListings] = useState([]);
  const [brl, setBrl] = useState(null);
  const [rarityFilter, setRarityFilter] = useState('todas');
  const [msg, setMsg] = useState('');
  const [buying, setBuying] = useState(null);
  const h = walletToken();
  const rarities = ['todas', 'comum', 'rara', 'epica', 'lendaria', 'ultra'];

  useEffect(() => {
    let alive = true;
    async function load() {
      try { const j = await marketApi('?list=1'); if (alive) { setListings(j.listings || []); setBrl(j.brl || null); } }
      catch { /* */ }
    }
    load(); return () => { alive = false; };
  }, []);

  const list = listings.filter(l => rarityFilter === 'todas' || l.rarity === rarityFilter);
  const myListings = listings.filter(l => l.seller_hash === h);

  const calcFinance = (priceUsdCents) => {
    const grossBrlCents = Math.round((priceUsdCents / 100) * (brl || 5) * 100);
    const netBrlCents = Math.max(0, grossBrlCents - TRANSACTION_FIXED_FEE_BRL_CENTS);
    const sellerAmountCents = Math.round(netBrlCents * 0.70);
    const platformFeeCents = netBrlCents - sellerAmountCents;
    return { grossBrlCents, netBrlCents, sellerAmountCents, platformFeeCents };
  };

  const listMy = async (owned) => {
    setMsg('');
    try {
      const price = prompt('Preço em dólares (USD) para esta carta:', '10');
      if (!price || isNaN(price)) return;
      const cents = Math.round(Number(price) * 100);
      if (cents < 10) { setMsg('Preço mínimo: $0,10'); return; }
      const f = calcFinance(cents);
      const confirmMsg = 'Cliente paga: ' + fmtUsd(cents) + ' (' + fmtBrl(f.grossBrlCents, brl || 5) + ')\n' + 'Taxa transacao: ' + fmtBrl(TRANSACTION_FIXED_FEE_BRL_CENTS, brl || 5) + '\n' + 'Valor liquido: ' + fmtBrl(f.netBrlCents, brl || 5) + '\n' + 'Voce recebe (70%): ' + fmtBrl(f.sellerAmountCents, brl || 5) + '\n' + 'Plataforma fica (30%): ' + fmtBrl(f.platformFeeCents, brl || 5) + '\n\nConfirmar anuncio?';
      if (!confirm(confirmMsg)) return;
      await marketApi('', { action: 'list', owned_id: owned.id, price_usd_cents: cents });
      setMsg('Carta colocada à venda!');
      const j = await marketApi('?list=1');
      setListings(j.listings || []);
    } catch (e) { setMsg(e.message); }
  };

  const buy = async (listing) => {
    setBuying(listing.id); setMsg('');
    try {
      await marketApi('', { action: 'buy', listing_id: listing.id });
      setMsg('Compra realizada! Carta transferida para sua carteira.');
      setBuying(null);
      const j = await marketApi('?list=1');
      setListings(j.listings || []);
    } catch (e) { setBuying(null); setMsg(e.message); }
  };

  return (
    <div className="uft-market" style={{ minHeight: '100vh', background: '#030305', color: '#fff', fontFamily: "'Inter', sans-serif" }}>
      {Header && <Header />}
      <section style={{ position: 'relative', minHeight: '60vh', padding: '8.5rem 1.2rem 5rem', display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
        <div style={{ position: 'relative', zIndex: 2, width: '100%', maxWidth: 1200, margin: '0 auto', textAlign: 'center' }}>
          <Link to="/uft/album" style={{ textDecoration: 'none', color: '#ffcc0d', fontWeight: 900, letterSpacing: '.2em', textTransform: 'uppercase', fontSize: '.7rem' }}>← Meu Álbum</Link>
          <h1 style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: 'clamp(3rem,10vw,6rem)', lineHeight: '.8', margin: '.8rem 0 .3rem', letterSpacing: '.02em', background: 'linear-gradient(180deg,#fffbe8 0%,#ffe08a 22%,#c8901a 46%,#5c3d04 50%,#e9b43a 56%,#fff0b8 78%,#b07a12 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', filter: 'drop-shadow(0 2px 0 #3a2602) drop-shadow(0 10px 25px rgba(0,0,0,.8)) drop-shadow(0 0 40px rgba(255,190,40,.35))' }}>MERCADO</h1>
          <div style={{ fontSize: 'clamp(.8rem,1.8vw,1.1rem)', color: '#fff', marginBottom: '1rem' }}>Arcanos da Tinta · Compra e venda entre usuários</div>
        </div>
      </section>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 1rem 5rem' }}>
        {msg && <div style={{ background: 'rgba(255,106,0,.08)', border: '1px solid rgba(255,106,0,.35)', borderRadius: '12px', padding: '1rem 1.2rem', marginBottom: '1rem', color: '#fff', fontWeight: 900 }}>{msg}</div>}
        {brl && <div style={{ background: 'rgba(255,204,13,.08)', border: '1px solid rgba(255,204,13,.3)', borderRadius: '12px', padding: '1rem 1.2rem', marginBottom: '1.5rem', color: '#fff', fontSize: '.9rem' }}>Cotação do dólar: R$ {brl.toFixed(2)} · Cliente paga valor bruto · Valor líquido dividido 70% (vendedor) / 30% (plataforma)</div>}
        <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap', margin: '2rem 0 1rem' }}>
          {rarities.map(r => (
            <button key={r} onClick={() => setRarityFilter(r)} style={{ padding: '.45rem .9rem', borderRadius: '999px', fontWeight: 800, fontSize: '.8rem', cursor: 'pointer', textTransform: 'uppercase', border: '1px solid ' + (rarityFilter === r ? '#ffcc0d' : 'rgba(255,255,255,.15)'), background: rarityFilter === r ? '#ffcc0d' : 'transparent', color: rarityFilter === r ? '#000' : 'rgba(255,255,255,.75)' }}>
              {r === 'todas' ? 'Todas' : RAR_LABEL[r]} <span style={{ opacity: .6, marginLeft: '.3rem' }}>{list.filter(l => rarityFilter === 'todas' || l.rarity === r).length}</span>
            </button>
          ))}
        </div>

        {myListings.length > 0 && (
          <div style={{ marginBottom: '2rem' }}>
            <h3 style={{ color: '#ffcc0d', fontFamily: 'Anton,Impact', fontSize: '1.5rem', textTransform: 'uppercase' }}>Minhas cartas à venda</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(190px,1fr))', gap: '1.2rem' }}>
              {myListings.map(l => {
                const c = DECK[l.card_key]; const f = calcFinance(l.price_usd_cents);
                return (
                  <div key={l.id} style={{ position: 'relative' }}>
                    <div style={{ width: '190px', aspectRatio: '5/7', borderRadius: '12px', padding: '7px', display: 'flex', flexDirection: 'column', gap: '4px', transformStyle: 'preserve-3d', background: 'linear-gradient(160deg,' + (RAR_COLOR[l.rarity] || '#fff') + ',#0b0b0f 46%,' + (RAR_COLOR[l.rarity] || '#fff') + ')', boxShadow: '0 18px 40px rgba(0,0,0,.6), 0 0 30px ' + (RAR_COLOR[l.rarity] || '#fff') + '80' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#0b0b0f', borderRadius: '6px 6px 2px 2px', padding: '.25rem .45rem' }}>
                        <span style={{ fontFamily: 'Oswald,sans-serif', fontWeight: 700, fontSize: '.62rem', letterSpacing: '.18em', textTransform: 'uppercase', color: RAR_COLOR[l.rarity] || '#fff' }}>{l.rarity.toUpperCase()}</span>
                        <span style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '.95rem', color: '#fff', background: RAR_COLOR[l.rarity] || '#fff', color: '#000', borderRadius: '999px', padding: '0 .45rem', lineHeight: 1.35 }}>{c?.power || l.power || 0}</span>
                      </div>
                      <div style={{ flex: 1, minHeight: 0, borderRadius: '3px', background: '#111 center/cover', boxShadow: 'inset 0 0 0 2px #000,inset 0 0 0 3px ' + (RAR_COLOR[l.rarity] || '#fff') }}></div>
                      <div style={{ background: '#0b0b0f', padding: '.3rem .45rem 0', fontFamily: 'Anton,Impact,sans-serif', fontSize: '1rem', letterSpacing: '.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#fff' }}>{c?.name || l.card_key}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', background: '#0b0b0f', borderRadius: '2px 2px 6px 6px', padding: '.2rem .45rem', fontSize: '.6rem', fontWeight: 800, color: RAR_COLOR[l.rarity] || '#fff', letterSpacing: '.05em' }}>{fmtUsd(l.price_usd_cents)}</div>
                    </div>
                    <div style={{ marginTop: '.5rem', width: '100%', padding: '.4rem', background: 'rgba(255,204,13,.08)', borderRadius: '8px', fontSize: '.65rem', color: 'rgba(255,255,255,.7)', lineHeight: 1.3 }}>
                      <div style={{ fontWeight: 900, color: '#ffcc0d', marginBottom: '.1rem' }}>Você recebe:</div>
                      <div>{fmtBrl(f.sellerAmountCents, brl || 5)}</div>
                      <div style={{ fontSize: '.55rem', color: 'rgba(255,255,255,.5)', marginTop: '.1rem' }}>Plataforma: {fmtBrl(f.platformFeeCents, brl || 5)}</div>
                    </div>
                    <button onClick={() => setMsg('Em breve: botão de cancelar aqui.')} style={{ marginTop: '.5rem', width: '100%', padding: '.5rem', background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.2)', color: '#fff', borderRadius: '8px', cursor: 'pointer', fontSize: '.75rem' }}>Minha venda</button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <h3 style={{ color: '#ffcc0d', fontFamily: 'Anton,Impact', fontSize: '1.5rem', textTransform: 'uppercase', marginTop: '2rem' }}>Cartas à venda</h3>
        {list.length === 0 ? (
          <div style={{ minHeight: 360, marginTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', color: 'rgba(255,255,255,.6)' }}>
            <div style={{ fontSize: '3rem', marginBottom: '.5rem' }}>🎴</div>
            <h3>Nenhuma carta à venda no momento</h3>
            <p>Seja o primeiro a colocar um Arcano no mercado.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(190px,1fr))', gap: '1.2rem' }}>
            {list.map(l => {
              const c = DECK[l.card_key]; const isMine = l.seller_hash === h; const f = calcFinance(l.price_usd_cents);
              return (
                <div key={l.id} style={{ position: 'relative' }}>
                  <div style={{ width: '190px', aspectRatio: '5/7', borderRadius: '12px', padding: '7px', display: 'flex', flexDirection: 'column', gap: '4px', transformStyle: 'preserve-3d', background: 'linear-gradient(160deg,' + (RAR_COLOR[l.rarity] || '#fff') + ',#0b0b0f 46%,' + (RAR_COLOR[l.rarity] || '#fff') + ')', boxShadow: '0 18px 40px rgba(0,0,0,.6), 0 0 30px ' + (RAR_COLOR[l.rarity] || '#fff') + '80' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#0b0b0f', borderRadius: '6px 6px 2px 2px', padding: '.25rem .45rem' }}>
                      <span style={{ fontFamily: 'Oswald,sans-serif', fontWeight: 700, fontSize: '.62rem', letterSpacing: '.18em', textTransform: 'uppercase', color: RAR_COLOR[l.rarity] || '#fff' }}>{l.rarity.toUpperCase()}</span>
                      <span style={{ fontFamily: 'Anton,Impact,sans-serif', fontSize: '.95rem', color: '#fff', background: RAR_COLOR[l.rarity] || '#fff', color: '#000', borderRadius: '999px', padding: '0 .45rem', lineHeight: 1.35 }}>{c?.power || l.power || 0}</span>
                    </div>
                    <div style={{ flex: 1, minHeight: 0, borderRadius: '3px', background: '#111 center/cover', boxShadow: 'inset 0 0 0 2px #000,inset 0 0 0 3px ' + (RAR_COLOR[l.rarity] || '#fff') }}></div>
                    <div style={{ background: '#0b0b0f', padding: '.3rem .45rem 0', fontFamily: 'Anton,Impact,sans-serif', fontSize: '1rem', letterSpacing: '.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#fff' }}>{c?.name || l.card_key}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', background: '#0b0b0f', borderRadius: '2px 2px 6px 6px', padding: '.2rem .45rem', fontSize: '.6rem', fontWeight: 800, color: RAR_COLOR[l.rarity] || '#fff', letterSpacing: '.05em' }}>{fmtUsd(l.price_usd_cents)} · {fmtBrl(f.grossBrlCents, brl || 5)}</div>
                  </div>
                  {isMine ? (
                    <button style={{ marginTop: '.5rem', width: '100%', padding: '.5rem', background: 'transparent', border: '1px solid rgba(255,255,255,.2)', color: 'rgba(255,255,255,.5)', borderRadius: '8px', cursor: 'not-allowed', fontSize: '.75rem' }}>Minha venda</button>
                  ) : (
                    <button onClick={() => buy(l)} style={{ marginTop: '.5rem', width: '100%', padding: '.5rem', background: 'linear-gradient(180deg,#ff9a3c,#a33d00)', border: 'none', color: '#fff', borderRadius: '8px', cursor: buying === l.id ? 'not-allowed' : 'pointer', fontSize: '.75rem', fontWeight: 900, opacity: buying === l.id ? .5 : 1 }}>{buying === l.id ? 'Comprando...' : `Comprar ${fmtUsd(l.price_usd_cents)}`}</button>
                  )}
                  <div style={{ marginTop: '.4rem', width: '100%', padding: '.3rem .4rem', background: 'rgba(255,204,13,.06)', borderRadius: '6px', fontSize: '.6rem', color: 'rgba(255,255,255,.6)', lineHeight: 1.2 }}>
                    <div style={{ fontWeight: 900, color: '#ffcc0d', marginBottom: '.1rem' }}>Você paga:</div>
                    <div>{fmtBrl(f.grossBrlCents, brl || 5)}</div>
                    <div style={{ fontSize: '.5rem', color: 'rgba(255,255,255,.5)', marginTop: '.1rem' }}>Taxa: {fmtBrl(TRANSACTION_FIXED_FEE_BRL_CENTS, brl || 5)} · Líquido: {fmtBrl(f.netBrlCents, brl || 5)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p style={{ fontSize: '.8rem', marginTop: '2rem', color: 'rgba(255,255,255,.6)', lineHeight: 1.5 }}>
          ⚠️ Compra e venda entre usuários envolve dinheiro real. Este módulo registra a transferência da carta e o valor da venda;
          o pagamento entre comprador e vendedor deve ser combinado fora do jogo (Pix, etc.) ou com um gateway de pagamento integrado.
        </p>
        <p style={{ fontSize: '.75rem', marginTop: '.5rem', color: 'rgba(255,255,255,.5)' }}>
          Regras: cliente paga o valor bruto · desconta taxa de transação · valor líquido dividido 70% (vendedor) / 30% (plataforma Mestres da Tattoo).
        </p>
      </div>
    </div>
  );
}


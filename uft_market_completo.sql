-- =====================================================================
-- UFT · MERCADO DE CARTAS P2P — ARCANOS DA TINTA
-- Rode este arquivo UNICO no SQL Editor do Supabase.
-- =====================================================================

-- 1. Anuncios de cartas a venda
CREATE TABLE IF NOT EXISTS uft_market_listings (
  id bigserial PRIMARY KEY,
  seller_hash text NOT NULL,
  owned_id bigint NOT NULL REFERENCES uft_owned(id) ON DELETE CASCADE,
  card_key text NOT NULL,
  rarity text NOT NULL,
  price_usd_cents int NOT NULL CHECK (price_usd_cents > 0),
  status text DEFAULT 'active' CHECK (status IN ('active', 'sold', 'cancelled')),
  created_at timestamptz DEFAULT now(),
  sold_at timestamptz
);
CREATE INDEX IF NOT EXISTS uft_market_listings_active ON uft_market_listings(status, created_at DESC);
CREATE INDEX IF NOT EXISTS uft_market_listings_seller ON uft_market_listings(seller_hash);

-- 2. Historico de vendas (com financeiro completo)
CREATE TABLE IF NOT EXISTS uft_market_sales (
  id bigserial PRIMARY KEY,
  card_key text NOT NULL,
  rarity text NOT NULL,
  price_usd_cents int NOT NULL,
  price_brl_cents int NOT NULL,
  usd_to_brl numeric NOT NULL,
  seller_hash text NOT NULL,
  buyer_hash text NOT NULL,
  created_at timestamptz DEFAULT now(),
-- Financeiro:
  gross_amount_cents int,        -- valor bruto que o cliente pagou (em centavos BRL)
  transaction_fee_cents int DEFAULT 0,  -- taxa de transacao (ex: Asaas PIX R$ 1,99)
  net_amount_cents int,          -- valor liquido apos desconto da taxa
  seller_amount_cents int,       -- 70% do liquido para o vendedor
  platform_fee_cents int,        -- 30% do liquido para a plataforma (Mestres da Tattoo)
  platform_fee_pct int DEFAULT 30,
  currency text DEFAULT 'USD'
);
CREATE INDEX IF NOT EXISTS uft_market_sales_card ON uft_market_sales(card_key, created_at DESC);

-- 3. Link da carta com o anuncio
ALTER TABLE uft_owned ADD COLUMN IF NOT EXISTS market_listing_id bigint REFERENCES uft_market_listings(id);

-- 4. RLS (Row Level Security)
ALTER TABLE uft_market_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE uft_market_sales ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "uft_market_listings read" ON uft_market_listings;
CREATE POLICY "uft_market_listings read" ON uft_market_listings FOR SELECT USING (status = 'active');
DROP POLICY IF EXISTS "uft_market_sales read" ON uft_market_sales;
CREATE POLICY "uft_market_sales read" ON uft_market_sales FOR SELECT USING (true);

-- 5. Resultado
SELECT 'Mercado de Cartas P2P criado com sucesso' AS ok;

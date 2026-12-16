-- UFT · MERCADO DE CARTAS P2P — FINANCEIRO COMPLETO
-- Colunas: valor bruto, taxa transacao, valor liquido, divisao 70/30

ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS gross_amount_cents int;
ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS transaction_fee_cents int DEFAULT 0;
ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS net_amount_cents int;
ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS seller_amount_cents int;
ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS platform_fee_cents int;
ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS platform_fee_pct int DEFAULT 30;
ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS currency text DEFAULT 'USD';

SELECT 'Financeiro do mercado atualizado (bruto, taxa, liquido, 70/30)' AS ok;

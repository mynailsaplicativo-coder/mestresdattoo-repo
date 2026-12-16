-- UFT · COMISSÃO DA LOJA (30%) NAS VENDAS DE CARTAS
-- Rode este SQL no Supabase para adicionar as colunas de comissão
-- ao histórico de vendas do mercado.

ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS seller_amount_cents int;
ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS platform_fee_cents int;
ALTER TABLE uft_market_sales ADD COLUMN IF NOT EXISTS platform_fee_pct int DEFAULT 30;

SELECT 'Comissao da loja (30%) adicionada ao mercado' AS ok;

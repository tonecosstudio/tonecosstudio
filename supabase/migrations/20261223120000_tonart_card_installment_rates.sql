-- Taxas do cartão por número de parcelas.
--
-- Aplicar depois de 20261223090000. Só libera a leitura pública de uma chave:
-- o site mostra as parcelas quando o admin preenche e liga em
-- `/home-rank/admin/calculadora`. A gravação continua só pela RPC do admin.
-- Não insere taxa nenhuma: sem a chave, o cliente vê apenas o preço no Pix.
begin;

create policy tonart_system_settings_public_card_rates on public.system_settings
  for select to anon, authenticated using (key = 'card_installment_rates');

notify pgrst, 'reload schema';
commit;

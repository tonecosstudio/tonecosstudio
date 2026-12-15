# Manifesto — geração anterior de migrations (nunca aplicada a este banco)

**Data:** 2026-12-15 · **Frente:** SITE-MIGRATIONS-ALINHA-2 (alinhamento do histórico de migrations do site TONART)
**Projeto:** `tonecosstudio-site` (Supabase ref `icmtmaakjucmuzxnofkd`)

## O que é esta pasta

Os 264 arquivos `.sql` desta pasta são a **geração anterior** das migrations do projeto (259 de março–setembro/2026, na numeração manual antiga, + 5 residuais de nov–dez/2026). Eles desenharam um sistema (produção, Stripe, créditos de assinatura, admin, IA de catálogo) que **nunca foi aplicado ao banco de produção atual** — o histórico gravado deste banco (`supabase_migrations.schema_migrations`) começa em 2026-11-05 e a geração viva é a de novembro/2026 em diante.

Eles estavam dentro de `supabase/migrations/`, onde a Supabase CLI trata **a pasta inteira** como a linhagem deste banco: sem linha no histórico, qualquer `db push` tentaria aplicá-los (na ordem de versão, antes da fila legítima) — inclusive os 102 arquivos indeterminados, que podem conter DML (INSERT/UPDATE) e o executariam. Por isso saíram da pasta de migrations, por `git mv`, **sem apagar nada**: o desenho fica preservado e versionado aqui, e o histórico não é falsificado (nenhum destes arquivos foi marcado como aplicado).

## Prova (método e reprodução)

- Inventário de objetos (frente SITE-MIGRATIONS-ALINHA-EXEC, 2026-12-15): replay líquido sequencial dos 324 arquivos × inventário `pg_catalog` do banco vivo → **412 objetos locais sem existência no vivo** (85 tabelas/views · 323 funções · 4 enums); todas as 39 relações vivas têm criador local na geração de novembro.
- Âncora do histórico no momento do arquivamento: foto integral de `supabase_migrations.schema_migrations` com sha256 `5307ee4a48cf1693a3ccbe04376a298a6923a7873386b7c0417faf5a9f1baca8` (57 linhas), byte-idêntica entre a frente do mapa, a ALINHA-1 e a foto fresca da ALINHA-2.
- Os vereditos por arquivo abaixo foram **recomputados na ALINHA-2** com o mesmo instrumento da ALINHA-1 (mesmas expressões de extração de objetos T/F/E; "objetos líquidos do arquivo" = objetos criados pelo arquivo que sobrevivem ao replay líquido global), sobre o inventário vivo fresco — e reproduziram **exatamente** as contagens da ALINHA-1: 123 nunca aplicados · 21 mistos · 18 consistentes · 102 indeterminados. A conferência global também fechou idêntica (vivo=168 · líquido local=589 · locais fora do vivo=412 · vivos sem criador local=5).

**Leitura dos vereditos:** *nunca aplicado* = todos os objetos líquidos do arquivo estão ausentes do banco vivo · *misto* = parte dos objetos vive, parte não (supersessão parcial entre gerações) · *consistente* = nenhum objeto ausente (compatível com aplicado, sem provar — mesmo assim fora da linhagem, porque o histórico não tem a linha) · *indeterminado* = o arquivo não cria nenhum objeto T/F/E líquido (só ALTER/policy/índice/trigger/dado), então este instrumento não decide — **e é justamente o grupo que pode conter DML**, um dos motivos do arquivamento.

## Reversibilidade

Nada foi apagado: a mudança é um `git mv` versionado (commit do alinhamento, 2026-12-15). Qualquer arquivo volta a `supabase/migrations/` com outro `git mv` — mas voltar um arquivo à pasta o torna candidato a `db push` de novo; não faça isso sem alinhar o histórico junto.

## Os 264 arquivos, por veredito

### Nunca aplicados a este banco — 123 arquivos

_todos os objetos líquidos ausentes do vivo._

- `20260309142256_create_has_role_function.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309143550_fix_profiles_rls_policies.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309143938_create_support_and_notifications.sql` — 3 objeto(s) líquido(s) · 0 no vivo · 3 fora do vivo
- `20260309144007_create_production_tables.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309144104_fix_infinite_recursion_rls.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309144710_create_helper_functions.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309145035_add_missing_profile_columns_and_functions.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309151524_create_catalog_and_pricing_tables.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309151804_create_coins_and_pricing_system.sql` — 6 objeto(s) líquido(s) · 0 no vivo · 6 fora do vivo
- `20260309152018_fix_price_categories_and_add_collection_pricing.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309152207_create_pricing_context_multipliers.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309152420_create_coin_exchange_rate.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309153324_create_production_queue.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309153505_create_character_choices.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309153709_add_missing_columns_and_relationships.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309154818_add_name_image_to_collection_characters.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309161445_create_collections_financial_summary_view.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309161854_create_user_roles_compatibility_view.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309162043_add_last_message_at_to_support_conversations.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309162530_create_quick_replies_table.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309162815_create_admin_notification_settings_table.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309163045_add_admin_notifications_columns_and_rpc.sql` — 3 objeto(s) líquido(s) · 0 no vivo · 3 fora do vivo
- `20260309163330_create_user_notifications_and_system_settings_view.sql` — 3 objeto(s) líquido(s) · 0 no vivo · 3 fora do vivo
- `20260309163615_create_monthly_production_and_rpc_functions.sql` — 6 objeto(s) líquido(s) · 0 no vivo · 6 fora do vivo
- `20260309164430_create_support_messages_table.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309165245_create_support_attachments_table.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309165530_create_payment_methods_table.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260309172324_add_models_columns_and_model_likes_table.sql` — 3 objeto(s) líquido(s) · 0 no vivo · 3 fora do vivo
- `20260309172921_create_wishlist_table.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260309180000_create_security_incidents_table.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260309180500_create_stripe_tables.sql` — 6 objeto(s) líquido(s) · 0 no vivo · 6 fora do vivo
- `20260524000000_harden_profiles_role_updates.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260524000001_harden_notification_action_urls.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260524000002_harden_sensitive_rpc_and_public_reads.sql` — 8 objeto(s) líquido(s) · 0 no vivo · 8 fora do vivo
- `20260525000000_restore_super_admin_admin_role_alias.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260525020000_user_notifications_schema_ssot.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260525030000_cancel_standalone_non_payment_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525041000_cycle_cutoff_and_admin_cancel_rpc.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260525042000_standalone_purchase_admin_rpc_ssot.sql` — 13 objeto(s) líquido(s) · 0 no vivo · 13 fora do vivo
- `20260525043000_pause_subscription_atomic_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525044000_admin_catalog_management_rpcs.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260525047000_admin_collections_management_rpcs.sql` — 14 objeto(s) líquido(s) · 0 no vivo · 14 fora do vivo
- `20260525048000_admin_production_management_rpcs.sql` — 11 objeto(s) líquido(s) · 0 no vivo · 11 fora do vivo
- `20260525049000_admin_quick_replies_notifications_rpcs.sql` — 7 objeto(s) líquido(s) · 0 no vivo · 7 fora do vivo
- `20260525051000_admin_character_choice_rpcs.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260525051500_create_production_stages.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525052000_admin_photo_metadata_rpcs.sql` — 9 objeto(s) líquido(s) · 0 no vivo · 9 fora do vivo
- `20260525053000_admin_stage_completion_rpcs.sql` — 6 objeto(s) líquido(s) · 0 no vivo · 6 fora do vivo
- `20260525054000_admin_production_assignment_log_rpc.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260525055000_admin_order_notification_rpcs.sql` — 8 objeto(s) líquido(s) · 0 no vivo · 8 fora do vivo
- `20260525056000_admin_subscription_delivery_status_rpc.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260525058000_admin_deactivate_collection_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525059000_admin_profile_role_rpcs.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525060000_submit_standalone_balance_voucher_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525061000_cancel_subscription_atomic_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525062000_create_standalone_purchase_atomic_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525063000_create_subscription_atomic_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525064000_admin_images_queue_reject_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525065000_sync_automatic_groups_rpc.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260525066000_admin_chat_group_management_rpcs.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260525068000_admin_payment_method_rpcs.sql` — 6 objeto(s) líquido(s) · 0 no vivo · 6 fora do vivo
- `20260525070000_customer_subscription_mutation_rpcs.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525072000_payment_file_upload_rpcs.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260525073000_support_payment_mutation_rpcs.sql` — 10 objeto(s) líquido(s) · 0 no vivo · 10 fora do vivo
- `20260525074000_admin_group_message_rpcs.sql` — 13 objeto(s) líquido(s) · 0 no vivo · 13 fora do vivo
- `20260525075000_admin_pricing_configuration_rpcs.sql` — 11 objeto(s) líquido(s) · 0 no vivo · 11 fora do vivo
- `20260525077000_support_conversation_profile_rpcs.sql` — 15 objeto(s) líquido(s) · 0 no vivo · 15 fora do vivo
- `20260525078000_subscription_credit_mutation_rpcs.sql` — 25 objeto(s) líquido(s) · 0 no vivo · 25 fora do vivo
- `20260525081000_holiday_mutation_rpcs.sql` — 6 objeto(s) líquido(s) · 0 no vivo · 6 fora do vivo
- `20260525083000_customer_character_choice_rpcs.sql` — 4 objeto(s) líquido(s) · 0 no vivo · 4 fora do vivo
- `20260525084000_subscription_delivery_tracking_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260525085000_email_delivery_log_rpcs.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260525086000_customer_profile_capacity_order_rpcs.sql` — 6 objeto(s) líquido(s) · 0 no vivo · 6 fora do vivo
- `20260525087000_collector_production_mutation_rpcs.sql` — 16 objeto(s) líquido(s) · 0 no vivo · 16 fora do vivo
- `20260525088000_email_notification_event_rpc.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260525089000_stripe_event_mutation_rpcs.sql` — 9 objeto(s) líquido(s) · 0 no vivo · 9 fora do vivo
- `20260525091000_ai_catalog_mutation_rpcs.sql` — 13 objeto(s) líquido(s) · 0 no vivo · 13 fora do vivo
- `20260528101000_catalog_import_curation_queue.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260528102000_catalog_publish_import_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260528110000_cron_job_logging_infrastructure.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260528121000_should_send_notification_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260530100000_catalog_publish_dedupe_metadata.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260530101000_catalog_import_batches.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260530102000_collection_public_status_rpc.sql` — 3 objeto(s) líquido(s) · 0 no vivo · 3 fora do vivo
- `20260530104000_collection_release_schedule.sql` — 4 objeto(s) líquido(s) · 0 no vivo · 4 fora do vivo
- `20260531120000_collection_character_gallery_images.sql` — 5 objeto(s) líquido(s) · 0 no vivo · 5 fora do vivo
- `20260531124500_collection_character_admin_public_metadata.sql` — 4 objeto(s) líquido(s) · 0 no vivo · 4 fora do vivo
- `20260601001000_model_gallery_images.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260614110738_fix_profile_completion_recursion.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260614110842_fix_profile_upsert_email_seed.sql` — 4 objeto(s) líquido(s) · 0 no vivo · 4 fora do vivo
- `20260615121836_make_production_limit_reader_invoker.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260615122503_materialize_public_model_like_counts.sql` — 3 objeto(s) líquido(s) · 0 no vivo · 3 fora do vivo
- `20260615125220_make_read_only_profile_rpcs_invoker.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260615134127_make_notification_rpcs_invoker.sql` — 6 objeto(s) líquido(s) · 0 no vivo · 6 fora do vivo
- `20260615134459_move_profile_mutation_bodies_to_private_schema.sql` — 16 objeto(s) líquido(s) · 0 no vivo · 16 fora do vivo
- `20260615142639_move_group_admin_rpcs_to_private_schema.sql` — 13 objeto(s) líquido(s) · 0 no vivo · 13 fora do vivo
- `20260615143237_move_support_payment_rpcs_to_private_schema.sql` — 21 objeto(s) líquido(s) · 0 no vivo · 21 fora do vivo
- `20260621182630_make_profile_self_service_rpcs_invoker.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260622001719_make_create_user_notification_invoker.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260622002308_harden_order_migration_rpc_invoker.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260622003725_harden_pending_subscription_rpc_invoker.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260622004123_move_profile_bootstrap_helper_private.sql` — 3 objeto(s) líquido(s) · 0 no vivo · 3 fora do vivo
- `20260622064140_revoke_authenticated_admin_rpc_execute.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260623050526_expose_public_cycles_view.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260831053500_fix_customer_character_choice_ids_and_deadlines.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260831061000_canonical_character_choice_window.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260831062000_choice_request_reminder_state.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260831065000_enforce_character_choice_request_state.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260913171000_manual_payment_status_history_trigger.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260915205836_secure_support_attachment_storage.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260915211727_reconcile_fail_closed_production_capacity.sql` — 6 objeto(s) líquido(s) · 0 no vivo · 6 fora do vivo
- `20260916001506_rebuild_production_workflow_ssot.sql` — 17 objeto(s) líquido(s) · 0 no vivo · 17 fora do vivo
- `20260916001632_align_production_entry_and_assignment_audit.sql` — 4 objeto(s) líquido(s) · 0 no vivo · 4 fora do vivo
- `20260916103513_reconcile_pricing_tier_contract.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260916114459_admin_pricing_tier_snapshot_rpc.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260916120926_expand_admin_pricing_snapshot_purchase_modes.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260916121355_expand_admin_pricing_snapshot_configuration.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260916122121_admin_bulk_assign_collections_snapshot.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20260916131805_consolidate_manual_payment_info_timeline.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260916143602_stop_dual_writing_manual_payment_info_requests.sql` — 2 objeto(s) líquido(s) · 0 no vivo · 2 fora do vivo
- `20260916154052_reconcile_delivery_choice_integrity.sql` — 3 objeto(s) líquido(s) · 0 no vivo · 3 fora do vivo
- `20260917134500_fix_admin_price_category_description_drift.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo
- `20261114102000_sync_subscription_payment_review.sql` — 1 objeto(s) líquido(s) · 0 no vivo · 1 fora do vivo

### Mistos (supersessão parcial) — 21 arquivos

_parte dos objetos vive, parte não._

- `20260309141843_create_profiles_and_admin_system.sql` — 4 objeto(s) líquido(s) · 1 no vivo · 3 fora do vivo
- `20260309143736_create_core_tables.sql` — 6 objeto(s) líquido(s) · 5 no vivo · 1 fora do vivo
- `20260309143842_create_subscriptions_and_purchases.sql` — 9 objeto(s) líquido(s) · 8 no vivo · 1 fora do vivo
- `20260525040000_cycles_capacity_compatibility_ssot.sql` — 7 objeto(s) líquido(s) · 1 no vivo · 6 fora do vivo
- `20260525045000_admin_order_status_rpcs.sql` — 5 objeto(s) líquido(s) · 1 no vivo · 4 fora do vivo
- `20260525046000_admin_settings_pricing_rpcs.sql` — 10 objeto(s) líquido(s) · 5 no vivo · 5 fora do vivo
- `20260525050000_admin_payment_flow_rpcs.sql` — 7 objeto(s) líquido(s) · 5 no vivo · 2 fora do vivo
- `20260525067000_customer_manual_payment_creation_rpc.sql` — 2 objeto(s) líquido(s) · 1 no vivo · 1 fora do vivo
- `20260525071000_admin_subscription_payment_processing_rpc.sql` — 3 objeto(s) líquido(s) · 2 no vivo · 1 fora do vivo
- `20260525079000_coin_balance_refund_rpcs.sql` — 6 objeto(s) líquido(s) · 2 no vivo · 4 fora do vivo
- `20260525080000_delivery_cycle_bonus_mutation_rpcs.sql` — 15 objeto(s) líquido(s) · 5 no vivo · 10 fora do vivo
- `20260602091000_coin_purchase_mutation_ssot.sql` — 5 objeto(s) líquido(s) · 3 no vivo · 2 fora do vivo
- `20260615135259_move_low_ref_mutation_bodies_to_private_schema.sql` — 10 objeto(s) líquido(s) · 4 no vivo · 6 fora do vivo
- `20260622071444_move_remaining_authenticated_definers_to_private_api.sql` — 15 objeto(s) líquido(s) · 1 no vivo · 14 fora do vivo
- `20260831035000_fail_closed_production_capacity.sql` — 8 objeto(s) líquido(s) · 2 no vivo · 6 fora do vivo
- `20260831064000_validate_critical_system_settings.sql` — 2 objeto(s) líquido(s) · 1 no vivo · 1 fora do vivo
- `20260902072000_mvp_authority_hardening.sql` — 3 objeto(s) líquido(s) · 1 no vivo · 2 fora do vivo
- `20260915210212_fail_closed_subscription_credit_ssot.sql` — 2 objeto(s) líquido(s) · 1 no vivo · 1 fora do vivo
- `20260915230732_reconcile_subscription_delivery_contract_ssot.sql` — 2 objeto(s) líquido(s) · 1 no vivo · 1 fora do vivo
- `20260916001024_close_browser_commercial_and_notification_authority.sql` — 5 objeto(s) líquido(s) · 1 no vivo · 4 fora do vivo
- `20261114160000_tonecos_curated_subscription_models.sql` — 4 objeto(s) líquido(s) · 3 no vivo · 1 fora do vivo

### Consistentes com o vivo (sem provar aplicação) — 18 arquivos

_nenhum objeto líquido ausente do vivo._

- `20260525010000_admin_notifications_and_payment_audit_ssot.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260525057000_admin_subscription_payment_verification_rpc.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260525069000_customer_subscription_checkout_rpc.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260525090000_security_event_logger_rpc.sql` — 2 objeto(s) líquido(s) · 2 no vivo · 0 fora do vivo
- `20260528120000_admin_subscription_plan_configuration_rpc.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260602090500_coin_credit_mutation_ssot.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260602091500_coin_refund_mutation_ssot.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260602100000_subscription_payment_idempotency.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260602101000_subscription_payment_reference_ssot.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260602102000_coin_credit_reference_ssot.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260602104000_coin_balance_initialization_boundary.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260623045356_expose_public_catalog_models_view.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260831043000_remove_admin_cycle_capacity_fallback.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260831063000_align_admin_production_settings_authority.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20260915205645_secure_payment_voucher_storage.sql` — 3 objeto(s) líquido(s) · 3 no vivo · 0 fora do vivo
- `20260915230852_harden_subscription_delivery_schedule_ssot.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo
- `20261114104500_resubmit_subscription_payment_voucher.sql` — 2 objeto(s) líquido(s) · 2 no vivo · 0 fora do vivo
- `20261114223854_subscription_card_link_checkout.sql` — 1 objeto(s) líquido(s) · 1 no vivo · 0 fora do vivo

### Indeterminados — sem objetos T/F/E líquidos (podem conter DML) — 102 arquivos

_só ALTER/policy/índice/trigger/dado._

- `20260309141906_set_super_admin.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309150858_reload_schema_cache.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309151036_grant_permissions_refresh.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309152640_add_coin_value_to_price_categories.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309152744_fix_coin_packages_and_transactions_columns.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309154123_reload_schema_cache_fix_404.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309154412_add_missing_foreign_keys_relationships.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309154640_add_collection_character_id_to_purchases.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309155028_fix_admin_payment_methods_relationship.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309155247_add_missing_payment_status_values.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309155508_add_missing_manual_payments_columns.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309162206_add_deleted_at_to_chat_groups.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309163900_add_missing_columns_to_models.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309164145_add_missing_columns_to_support_conversations.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309164715_add_missing_columns_to_profiles.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309165000_reload_schema_cache_final.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309171041_add_missing_columns_to_pricing_tiers.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309171311_force_schema_reload_pricing_tiers.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309172527_add_pricing_tier_to_subscription_plans.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260309173117_create_notifications_view.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260429000000_harden_stripe_rls.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260429000001_harden_public_grants.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260429000002_harden_security_definer_search_path.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260525082000_audit_mutation_rpcs.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260528090000_catalog_curation_pricing.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260528100000_catalog_professional_taxonomy.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260529110000_catalog_dedupe_identity.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260530103000_collection_character_catalog_entries.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260531123000_collection_character_detail_metadata.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260531130000_thundercats_collection_metadata.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260602090000_coin_system_ssot_schema.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260602103000_subscription_payment_mutation_boundary.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260614154000_admin_save_quick_reply_shortcut_support.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615114317_harden_profile_support_attachment_rls.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615115705_set_system_settings_grouped_security_invoker.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615115918_harden_mutable_function_search_paths.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615120202_revoke_anon_security_definer_mutations.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615121358_harden_public_read_rpcs_remove_legacy_role_helpers.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615121641_disable_unused_pg_graphql.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615122015_consolidate_is_admin_role_policies.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615122303_scope_role_policies_to_authenticated.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615124006_remove_dead_profile_admin_rpcs_restrict_ai_pipeline.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615124432_move_edge_admin_rpcs_behind_service_role.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615124820_hide_internal_security_definer_helpers.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615125724_remove_legacy_notification_compatibility_surface.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615131154_restrict_delivery_maintenance_to_service_role.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615131713_remove_unused_capacity_alert_rpcs.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615132007_restrict_monthly_sales_increment_to_internal_flows.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615132304_remove_legacy_collection_choice_audit_rpc.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615132653_restrict_single_group_sync_to_internal_flows.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615133042_restrict_reminder_processor_to_service_role.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260615141130_harden_group_storage_subscription_rls.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260621175741_restrict_admin_payment_method_rpcs_to_service_role.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260621180929_restrict_email_delivery_log_rpcs_to_service_role.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260621190024_drop_duplicate_indexes.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260621190225_optimize_profile_payment_notification_rls_initplans.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260622001343_make_model_like_rpcs_invoker.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260622065746_route_quote_production_mutations_through_admin_gateway.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260622074645_tighten_profile_payment_rls_roles.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260622082843_make_admin_modify_policies_explicit.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260622083139_make_all_admin_rls_write_checks_explicit.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260622113034_narrow_non_public_rls_policy_roles.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260622113350_split_subscription_credit_public_authenticated_rls.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260622113710_disable_public_profile_collection_surface.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260623050918_restrict_monthly_production_anonymous_read.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260902073500_close_standalone_purchase_insert_authority.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260913151500_revoke_authenticated_payment_flow_dml.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260913152500_revoke_remaining_commercial_table_dml.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260913153500_revoke_authenticated_manual_payment_dml.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260913165000_revoke_authenticated_aux_payment_dml.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260913170500_restrict_admin_payment_method_table_writes.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260913225500_revoke_authenticated_production_photo_metadata_dml.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260915205231_reconcile_required_system_settings_baseline.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260915205452_disable_public_collection_mutation_surface.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260915205745_secure_payment_proofs_storage.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260915210006_restore_admin_payment_voucher_service_role_boundary.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916065639_route_monthly_sales_control_through_admin_gateway.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916082005_close_remaining_admin_table_dml.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916101325_index_high_traffic_foreign_keys.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916101635_prune_obsolete_admin_rls_and_optimize_owner_checks.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916101723_optimize_customer_rls_auth_initplans.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916102024_restore_chat_group_member_read_receipts.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916102206_close_legacy_support_notification_browser_writes.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916103410_close_legacy_pricing_browser_dml.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916105655_restore_admin_collection_tier_assignment_reads.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916110953_remove_dead_purchase_mode_subscription_plan_modify_policies.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916111056_remove_dead_system_settings_modify_policy.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916111204_optimize_admin_read_rls_initplans.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916111346_optimize_owner_admin_read_rls_initplans.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916111506_optimize_domain_owner_read_rls_initplans.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916111617_optimize_remaining_rls_auth_initplans.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916112253_prune_dead_select_only_admin_policies.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916112620_consolidate_permissive_rls_policies.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916112932_scope_public_reads_and_eliminate_rls_overlap.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916113105_index_active_catalog_foreign_keys.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916113415_restore_authenticated_public_model_reads.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916113622_restore_authenticated_owned_payment_reads.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916123710_allow_manual_payment_owner_timeline_read.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916131340_harden_manual_payment_required_fields.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260916152937_restrict_chat_group_metadata_to_members_or_admins.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20260917115000_restore_public_collection_pricing.sql` — 0 objetos T/F/E líquidos; pode conter DML
- `20261209120000_tonart_akatsuki_collection_seed.sql` — 0 objetos T/F/E líquidos; pode conter DML

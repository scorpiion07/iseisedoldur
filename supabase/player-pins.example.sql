-- Bu örneği player-pins.local.sql adıyla kopyalayıp PIN alanlarını değiştir.
-- PIN'leri arkadaş grubuyla güvenli bir kanaldan paylaş.

begin;

do $$
declare
  v_mert_pin text := 'MERT_PIN_BURAYA';
  v_durdu_pin text := 'DURDU_PIN_BURAYA';
  v_ali_pin text := 'ALI_PIN_BURAYA';
  v_cengiz_pin text := 'CENGIZ_PIN_BURAYA';
begin
  if v_mert_pin !~ '^[0-9]{4}$'
    or v_durdu_pin !~ '^[0-9]{4}$'
    or v_ali_pin !~ '^[0-9]{4}$'
    or v_cengiz_pin !~ '^[0-9]{4}$' then
    raise exception 'Önce tüm PIN alanlarını dört rakamla değiştir.';
  end if;

  insert into private.player_secrets (player_id, pin_hash)
  select id, extensions.crypt(v_mert_pin, extensions.gen_salt('bf')) from public.players where name = 'Mert'
  on conflict (player_id) do update set pin_hash = excluded.pin_hash, updated_at = now();

  insert into private.player_secrets (player_id, pin_hash)
  select id, extensions.crypt(v_durdu_pin, extensions.gen_salt('bf')) from public.players where name = 'Durdu'
  on conflict (player_id) do update set pin_hash = excluded.pin_hash, updated_at = now();

  insert into private.player_secrets (player_id, pin_hash)
  select id, extensions.crypt(v_ali_pin, extensions.gen_salt('bf')) from public.players where name = 'Ali'
  on conflict (player_id) do update set pin_hash = excluded.pin_hash, updated_at = now();

  insert into private.player_secrets (player_id, pin_hash)
  select id, extensions.crypt(v_cengiz_pin, extensions.gen_salt('bf')) from public.players where name = 'Cengiz'
  on conflict (player_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
end;
$$;

commit;

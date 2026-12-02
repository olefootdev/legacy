drop function if exists public.admin_import_legacy_v1_user(
  text, text, int, text, text, numeric, text, timestamptz
);
drop function if exists public.claim_legacy_olefoot_credit();

create or replace function public.admin_import_legacy_v1_user(
  p_email          text,
  p_bcrypt_hash    text,
  p_legacy_id      int,
  p_name           text,
  p_wallet         text,
  p_balance_wei    numeric,
  p_balance_human  text,
  p_snapshot_at    timestamptz
)
returns table (out_user_id uuid, action text)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text := lower(trim(p_email));
  v_uid uuid;
  v_action text;
begin
  if v_email is null or v_email = '' then
    raise exception 'email vazio';
  end if;
  if p_bcrypt_hash !~ '^\$2[aby]\$\d{2}\$.{53}$' then
    raise exception 'bcrypt hash inválido para %', v_email;
  end if;

  select id into v_uid from auth.users where lower(email) = v_email limit 1;

  if v_uid is not null then
    v_action := 'reused_existing';
  else
    v_uid := gen_random_uuid();
    insert into auth.users (
      id, instance_id, email, encrypted_password, email_confirmed_at,
      aud, role, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      v_uid,
      '00000000-0000-0000-0000-000000000000'::uuid,
      v_email,
      p_bcrypt_hash,
      now(),
      'authenticated',
      'authenticated',
      jsonb_build_object('provider','email','providers',jsonb_build_array('email')),
      jsonb_build_object('legacy_id', p_legacy_id, 'legacy_name', p_name, 'source','olefoot-v1'),
      now(),
      now(),
      '', '', '', ''
    );
    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(),
      v_uid,
      jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
      'email',
      v_email,
      null, now(), now()
    );
    v_action := 'created_new';
  end if;

  insert into public.legacy_olefoot_credits (
    user_id, legacy_id, email, wallet_address, balance_wei, balance_human, snapshot_at
  ) values (
    v_uid, p_legacy_id, v_email, p_wallet, p_balance_wei, p_balance_human, p_snapshot_at
  )
  on conflict (user_id) do update set
    balance_wei = excluded.balance_wei,
    balance_human = excluded.balance_human,
    snapshot_at = excluded.snapshot_at,
    legacy_id = excluded.legacy_id;

  return query select v_uid, v_action;
end;
$$;

revoke all on function public.admin_import_legacy_v1_user(
  text, text, int, text, text, numeric, text, timestamptz
) from public;
grant execute on function public.admin_import_legacy_v1_user(
  text, text, int, text, text, numeric, text, timestamptz
) to service_role;

create or replace function public.claim_legacy_olefoot_credit()
returns table (already_claimed boolean, out_balance_human text, out_credited_amount_wei numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.legacy_olefoot_credits%rowtype;
begin
  if v_uid is null then
    raise exception 'must be authenticated';
  end if;
  select * into v_row from public.legacy_olefoot_credits where user_id = v_uid;
  if not found then
    return query select false, null::text, null::numeric;
    return;
  end if;
  if v_row.credited_at is not null then
    return query select true, v_row.balance_human, v_row.credited_amount;
    return;
  end if;
  update public.legacy_olefoot_credits
     set credited_at = now(),
         credited_amount = balance_wei
   where user_id = v_uid;
  return query select false, v_row.balance_human, v_row.balance_wei;
end;
$$;

revoke all on function public.claim_legacy_olefoot_credit() from public;
grant execute on function public.claim_legacy_olefoot_credit() to authenticated;
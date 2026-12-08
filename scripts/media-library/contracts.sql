-- Runs only on the disposable fixture. Includes negative cases in a rolled-back transaction.
begin;
do $$
declare r text; op text;
begin
  foreach r in array array['anon','authenticated'] loop
    foreach op in array array['INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES'] loop
      if has_table_privilege(r,'gallery_items',op) or has_table_privilege(r,'media_draft_slots',op)
        then raise exception 'Unexpected % %',r,op; end if;
    end loop;
    if has_column_privilege(r,'gallery_items','media_state','SELECT')
      or has_any_column_privilege(r,'gallery_items','UPDATE')
      or has_any_column_privilege(r,'gallery_items','INSERT')
      or has_any_column_privilege(r,'media_draft_slots','SELECT')
      or has_function_privilege(r,'select_draft_media(text,integer,uuid,integer)','EXECUTE')
      then raise exception 'Unexpected public access'; end if;
  end loop;
end $$;
set local role service_role;
insert into gallery_items(id,title,is_active,media_state)
values ('00000000-0000-4000-8000-000000000049','Hidden fixture',false,'ready');
do $$
declare a uuid := '00000000-0000-4000-8000-000000000049';
begin
  perform select_draft_media('home.hero',1,a,1);
  perform select_draft_media('home.hero',2,a,1);
  perform select_draft_media('life.feature',1,a,1);
  if (select count(*) from media_draft_slots where asset_id=a and revision=2)<>2 then
    raise exception 'Duplicate or missing reference'; end if;
  begin
    update gallery_items set media_state='archived' where id=a;
    raise exception 'Archive accepted';
  exception when foreign_key_violation then null; end;
  begin
    delete from gallery_items where id=a;
    raise exception 'Delete accepted';
  exception when insufficient_privilege then null; end;
  update gallery_items set title='Edited' where id=a;
  begin
    perform select_draft_media('life.sideline',1,a,1);
    raise exception 'Stale asset accepted';
  exception when raise_exception then if sqlerrm<>'Unavailable or stale media' then raise; end if; end;
  begin
    perform select_draft_media('home.hero',1,null,null);
    raise exception 'Stale slot accepted';
  exception when raise_exception then if sqlerrm<>'Unavailable or stale slot' then raise; end if; end;
  perform select_draft_media('home.hero',2,null,null);
  perform select_draft_media('life.feature',2,null,null);
  update gallery_items set media_state='archived' where id=a;
end $$;
set local role anon;
select title,category,image_url,thumbnail_url from gallery_items where is_active
 order by sort_order nulls last,created_at desc;
do $$ begin
  if (select count(id) from gallery_items)<>1 then raise exception 'Hidden media visible'; end if;
end $$;
rollback;
notify pgrst,'reload schema';

alter table public.result_scores
  add column if not exists attendance_score numeric,
  add column if not exists note_score numeric,
  add column if not exists test_score numeric;

create or replace function public.calculate_weighted_result_scores()
returns trigger
language plpgsql
as $$
declare
  weighted_ca numeric;
begin
  if new.attendance_score is not null
     or new.note_score is not null
     or new.test_score is not null then
    weighted_ca :=
      coalesce(new.attendance_score, 0)
      + coalesce(new.note_score, 0)
      + coalesce(new.test_score, 0);
    new.ca_score := weighted_ca;
  end if;

  new.total :=
    coalesce(new.ca_score, 0)
    + coalesce(new.exam_score, 0);

  return new;
end;
$$;

drop trigger if exists calculate_weighted_result_scores on public.result_scores;

create trigger calculate_weighted_result_scores
before insert or update of
  attendance_score,
  note_score,
  test_score,
  ca_score,
  exam_score
on public.result_scores
for each row
execute function public.calculate_weighted_result_scores();

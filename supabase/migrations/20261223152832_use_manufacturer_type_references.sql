-- Update the aircraft reference labels. Existing simulation records remain linked by tail.
update public.vyra_aircraft as f set model=m.new_name
from (values
  ('Aster 900','A350-900'),
  ('Nova 320','A320neo'),
  ('Vela 70','G800'),
  ('Kestrel 42','ATR 72-600')
) as m(old_name,new_name)
where f.model=m.old_name;
update public.vyra_reference as f set model=m.new_name
from (values
  ('Aster 900','A350-900'),
  ('Nova 320','A320neo'),
  ('Vela 70','G800'),
  ('Kestrel 42','ATR 72-600')
) as m(old_name,new_name)
where f.model=m.old_name;

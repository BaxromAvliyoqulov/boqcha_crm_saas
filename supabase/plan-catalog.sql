begin;
update public.saas_plans set max_children=100,max_employees=20,max_groups=10
where name='Sinov' and price=0 and not exists(select 1 from public.saas_subscriptions where plan_id=saas_plans.id);
insert into public.saas_plans(name,price,duration_days,max_children,max_employees,max_groups,description,features)
select tier||suffix,amount*factor/10,days,c,e,g,descr,
case when tier='Start' then array(select f from unnest(private.all_plan_features()) f where f not in ('attendance.face','children.face','roles.manage','staff.accounts','expenses.recurring','expenses.settle','reports.export'))
else private.all_plan_features() end
from (values ('Start',99000,30,5,3,'Kichik va oilaviy bog‘chalar uchun'),('Pro',199000,100,20,10,'Jamoaviy ishlash va Face ID uchun'),('Premium',349000,null,null,null,'Barcha funksiyalar va cheksiz joy')) as t(tier,amount,c,e,g,descr)
cross join (values ('',30,10),(' · 6 oy',180,54),(' · 12 oy',365,100)) as d(suffix,days,factor)
on conflict do nothing;
commit;

-- Convierte un usuario en administrador. Cambia TU_EMAIL por el email de Aleix.
update profiles set role='admin' where id=(select id from auth.users where email='TU_EMAIL');

-- Comprobación: debe aparecer tu email con role = admin
select u.email, p.role from public.profiles p join auth.users u on u.id = p.id;

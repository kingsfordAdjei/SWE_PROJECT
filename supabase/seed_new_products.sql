-- Add the new bedsheets, duvet set, sleepwear and comfy wear products.
-- Safe to run more than once: matches by product name.
-- Run in Supabase Dashboard -> SQL Editor after schema_store.sql has been run.

insert into public.products (id, name, category, description, price, stock, sizes, colors, image_url) values
  ('11111111-1111-4111-8111-111111111111', 'Bedsheets', 'Bedsheets', 'Breathable sateen bedsheets with a smooth, lustrous finish and deep fitted pockets.', 210.00, 40, 'Single,Double,Queen,King', 'Ivory,Sage,Blush,Sand', '/images/bedsheets.jpg'),
  ('11111111-1111-4111-8111-111111111112', 'Plain Bedsheets', 'Bedsheets', 'Minimalist plain cotton bedsheets — crisp, cool and effortless for everyday sleep.', 180.00, 45, 'Single,Double,Queen,King', 'White,Oat,Stone,Ivory', '/images/plain-bedsheets.jpg'),
  ('11111111-1111-4111-8111-111111111113', 'Duvet Set', 'Bedding', 'Three-piece duvet set with matching pillowcases, stitched for lasting softness.', 390.00, 28, 'Double,Queen,King', 'Ivory,Sand,Clay', '/images/duvet.jpg'),
  ('11111111-1111-4111-8111-111111111114', 'Sleep Wear', 'Sleepwear', 'Feather-soft cotton sleepwear set with a relaxed fit for cool, restful nights.', 165.00, 30, 'S,M,L,XL', 'Blush,Ivory,Sage', '/images/sleepwear.jpg'),
  ('11111111-1111-4111-8111-111111111115', 'Comfy Wear', 'Comfy Wear', 'Cosy brushed-knit loungewear for slow mornings and relaxed evenings at home.', 195.00, 25, 'S,M,L,XL', 'Oatmeal,Caramel,Stone', '/images/comfywear.jpg')
on conflict (name) do update set
  category = excluded.category,
  description = excluded.description,
  price = excluded.price,
  sizes = excluded.sizes,
  colors = excluded.colors,
  image_url = excluded.image_url;

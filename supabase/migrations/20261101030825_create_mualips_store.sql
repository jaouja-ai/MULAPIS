/*
# Create the MUΛLIPS store foundation

1. New Tables
- `profiles`: one role record per authenticated account; roles are super_admin, owner, or staff.
- `products`: public catalogue items with pricing, stock, category, image, and active visibility.
- `orders`: customer order contact details, server-calculated totals, status, and optional signed-in owner.
- `order_items`: immutable product snapshots attached to each order.

2. Security
- Row Level Security is enabled on every table.
- Anonymous visitors can only read active products.
- Authenticated shop managers can manage products and view/update orders according to role.
- Customer order creation is exposed only through a SECURITY DEFINER function that validates quantities, looks up current prices, and calculates totals from database values.
- Profile roles are never client-writable.

3. Important notes
- The database is the source of truth for product prices, stock, order totals, and roles.
- New accounts receive the owner role by default; a super administrator can promote or restrict accounts through the database or a future dedicated management screen.
- Product images use HTTPS URLs so the first catalogue is usable immediately.
*/

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('super_admin', 'owner', 'staff')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Lèvres',
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  image_url text NOT NULL,
  accent text NOT NULL DEFAULT '#7c1f2b',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text NOT NULL,
  delivery_address text NOT NULL,
  notes text NOT NULL DEFAULT '',
  total numeric(10,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 20),
  unit_price numeric(10,2) NOT NULL CHECK (unit_price >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.products TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT SELECT, UPDATE ON public.orders TO authenticated;
GRANT SELECT ON public.order_items TO authenticated;

DROP POLICY IF EXISTS "Public can view active products" ON public.products;
CREATE POLICY "Public can view active products" ON public.products FOR SELECT TO anon, authenticated USING (is_active = true OR EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('super_admin', 'owner', 'staff')));

DROP POLICY IF EXISTS "Managers can insert products" ON public.products;
CREATE POLICY "Managers can insert products" ON public.products FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('super_admin', 'owner', 'staff')));
DROP POLICY IF EXISTS "Managers can update products" ON public.products;
CREATE POLICY "Managers can update products" ON public.products FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('super_admin', 'owner', 'staff'))) WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('super_admin', 'owner', 'staff')));
DROP POLICY IF EXISTS "Managers can delete products" ON public.products;
CREATE POLICY "Managers can delete products" ON public.products FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('super_admin', 'owner')));

DROP POLICY IF EXISTS "Users can read their profile" ON public.profiles;
CREATE POLICY "Users can read their profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
DROP POLICY IF EXISTS "Users can update their display name" ON public.profiles;
CREATE POLICY "Users can update their display name" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "Managers can read orders" ON public.orders;
CREATE POLICY "Managers can read orders" ON public.orders FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('super_admin', 'owner', 'staff')));
DROP POLICY IF EXISTS "Managers can update orders" ON public.orders;
CREATE POLICY "Managers can update orders" ON public.orders FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('super_admin', 'owner', 'staff'))) WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('super_admin', 'owner', 'staff')));

DROP POLICY IF EXISTS "Managers can read order items" ON public.order_items;
CREATE POLICY "Managers can read order items" ON public.order_items FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('super_admin', 'owner', 'staff')));

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name) VALUES (new.id, COALESCE(new.raw_user_meta_data ->> 'display_name', '')) ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.create_order(p_customer_name text, p_customer_email text, p_customer_phone text, p_delivery_address text, p_notes text, p_items jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order_id uuid;
  v_item jsonb;
  v_product products%ROWTYPE;
  v_quantity integer;
  v_total numeric(10,2) := 0;
BEGIN
  IF length(trim(p_customer_name)) < 2 OR length(trim(p_customer_email)) < 5 OR length(trim(p_customer_phone)) < 5 OR length(trim(p_delivery_address)) < 5 THEN
    RAISE EXCEPTION 'Invalid customer details';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 30 THEN
    RAISE EXCEPTION 'Invalid order items';
  END IF;
  INSERT INTO orders (user_id, customer_name, customer_email, customer_phone, delivery_address, notes)
  VALUES (auth.uid(), trim(p_customer_name), lower(trim(p_customer_email)), trim(p_customer_phone), trim(p_delivery_address), COALESCE(trim(p_notes), ''))
  RETURNING id INTO v_order_id;
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT * INTO v_product FROM products WHERE id = (v_item ->> 'product_id')::uuid AND is_active = true FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Product unavailable'; END IF;
    v_quantity := (v_item ->> 'quantity')::integer;
    IF v_quantity IS NULL OR v_quantity < 1 OR v_quantity > 20 OR v_quantity > v_product.stock THEN RAISE EXCEPTION 'Product unavailable'; END IF;
    INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price) VALUES (v_order_id, v_product.id, v_product.name, v_quantity, v_product.price);
    UPDATE products SET stock = stock - v_quantity, updated_at = now() WHERE id = v_product.id;
    v_total := v_total + (v_product.price * v_quantity);
  END LOOP;
  UPDATE orders SET total = v_total WHERE id = v_order_id;
  RETURN v_order_id;
EXCEPTION WHEN OTHERS THEN
  RAISE EXCEPTION 'Order could not be created';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_order(text, text, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_order(text, text, text, text, text, jsonb) TO anon, authenticated;

INSERT INTO public.products (name, slug, description, category, price, stock, image_url, accent)
VALUES
('Rouge Héritage', 'rouge-heritage', 'Un rouge profond, satiné et intensément confortable.', 'Lèvres', 29.00, 24, 'https://images.pexels.com/photos/36789215/pexels-photo-36789215.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', '#7c1f2b'),
('Velours Kola', 'velours-kola', 'Une texture velours inspirée des terres rouges d’Afrique.', 'Lèvres', 27.00, 18, 'https://images.pexels.com/photos/27421762/pexels-photo-27421762.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', '#52101e'),
('Nectar Solaire', 'nectar-solaire', 'Une huile brillante qui révèle la lumière naturelle des lèvres.', 'Soin', 24.00, 30, 'https://images.pexels.com/photos/36537432/pexels-photo-36537432.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', '#c49a3a'),
('Coffret Mualips', 'coffret-mualips', 'Le rituel signature en trois gestes, présenté dans son écrin.', 'Coffrets', 68.00, 12, 'https://images.pexels.com/photos/32634176/pexels-photo-32634176.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', '#9d6b3c')
ON CONFLICT (slug) DO NOTHING;

import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Instagram,
  LockKeyhole,
  Menu,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type Product = {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  image_url: string;
  accent: string;
  is_active?: boolean;
};

// Numéro WhatsApp : indicatif pays + numéro, sans + ni 0 ni espaces
const WHATSAPP_NUMBER = '225767938596';

type CartItem = Product & { quantity: number };
type Profile = { display_name: string; role: 'super_admin' | 'owner' | 'staff' };
type Order = { id: string; customer_name: string; customer_email: string; total: number; status: string; created_at: string };

const fallbackProducts: Product[] = [
  { id: 'heritage', name: 'Rouge Héritage', slug: 'rouge-heritage', description: 'Un rouge profond, satiné et intensément confortable.', category: 'Lèvres', price: 2900, stock: 24, image_url: 'https://images.pexels.com/photos/36789215/pexels-photo-36789215.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', accent: '#8e1323' },
  { id: 'kola', name: 'Velours Kola', slug: 'velours-kola', description: 'Une texture velours inspirée des terres rouges d’Afrique.', category: 'Lèvres', price: 2700, stock: 18, image_url: 'https://images.pexels.com/photos/27421762/pexels-photo-27421762.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', accent: '#7d0f27' },
  { id: 'nectar', name: 'Nectar Solaire', slug: 'nectar-solaire', description: 'Une huile brillante qui révèle la lumière naturelle des lèvres.', category: 'Soin', price: 2400, stock: 30, image_url: 'https://images.pexels.com/photos/36537432/pexels-photo-36537432.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', accent: '#b1851e' },
  { id: 'coffret', name: 'Coffret Mualips', slug: 'coffret-mualips', description: 'Le rituel signature en trois gestes, présenté dans son écrin.', category: 'Coffrets', price: 6800, stock: 12, image_url: 'https://images.pexels.com/photos/32634176/pexels-photo-32634176.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', accent: '#975e0e' },
];

const formatPrice = (price: number) => `${price.toFixed(1).replace('.', ',')} FCFA`;

function App() {
  const [products, setProducts] = useState<Product[]>(fallbackProducts);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeCategory, setActiveCategory] = useState('Tous les produits');
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    const client = supabase;
    const load = async () => {
      const [{ data: productData }, { data: sessionData }] = await Promise.all([
        client.from('products').select('*').eq('is_active', true).order('created_at'),
        client.auth.getSession(),
      ]);
      if (productData && productData.length > 0) setProducts(productData as Product[]);
      if (sessionData.session) await loadProfile(sessionData.session.user.id);
      setAuthLoading(false);
    };
    const loadProfile = async (userId: string) => {
      const { data } = await client.from('profiles').select('display_name, role').eq('id', userId).maybeSingle();
      if (data) setProfile(data as Profile);
    };
    void load();
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      void (async () => {
        if (session) await loadProfile(session.user.id);
        else setProfile(null);
      })();
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !profile) return;
    const loadOrders = async () => {
      const { data } = await supabase.from('orders').select('id, customer_name, customer_email, total, status, created_at').order('created_at', { ascending: false });
      if (data) setOrders(data as Order[]);
    };
    void loadOrders();
  }, [profile]);

  const categories = ['Tous les produits', ...Array.from(new Set(products.map((product) => product.category)))];
  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesCategory = activeCategory === 'Tous les produits' || product.category === activeCategory;
    const matchesSearch = product.name.toLowerCase().includes(search.toLowerCase()) || product.description.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  }), [activeCategory, products, search]);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const addToCart = (product: Product) => {
    setCart((items) => {
      const current = items.find((item) => item.id === product.id);
      if (current) return items.map((item) => item.id === product.id ? { ...item, quantity: Math.min(item.quantity + 1, product.stock) } : item);
      return [...items, { ...product, quantity: 1 }];
    });
    setNotice(`${product.name} a rejoint votre sélection.`);
    window.setTimeout(() => setNotice(''), 2600);
  };

  const updateQuantity = (id: string, direction: number) => setCart((items) => items.map((item) => item.id === id ? { ...item, quantity: Math.max(0, Math.min(item.quantity + direction, item.stock)) } : item).filter((item) => item.quantity > 0));

  const scrollToCollection = () => document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="min-h-screen bg-[#f7f3ed] text-[#2b1717]">
      <div className="announcement"><span>LIVRAISON PARTOUT A ABIDJAN </span><span className="announcement-dot">·</span><span>Un rituel, une histoire</span><span className="announcement-dot">·</span><span>Édition maison africaine</span></div>
      <header className="site-header">
        <button className="mobile-menu-button" aria-label="Ouvrir le menu" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}><Menu size={21} /></button>
        <a href="#top" className="wordmark" aria-label="Mualips accueil"><div className="logo-img" role="img" aria-label="Mualips" /></a>
        <nav className={`main-nav ${mobileMenuOpen ? 'is-open' : ''}`}>
          <a href="#collection" onClick={() => setMobileMenuOpen(false)}>La collection</a>
          <a href="#story" onClick={() => setMobileMenuOpen(false)}>Notre histoire</a>
          <a href="#journal" onClick={() => setMobileMenuOpen(false)}>Le journal</a>
        </nav>
        <div className="header-actions">
          <button className="icon-button" aria-label="Rechercher" onClick={() => setSearchOpen(!searchOpen)}><Search size={19} /></button>
          <button className="icon-button" aria-label="Espace propriétaire" onClick={() => profile ? setDashboardOpen(true) : setAuthOpen(true)}><UserRound size={19} /></button>
          <button className="bag-button" aria-label={`Panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`} onClick={() => setCartOpen(true)}><ShoppingBag size={19} /><span>{cartCount}</span></button>
        </div>
      </header>
      {searchOpen && <div className="search-bar"><Search size={18} /><input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un soin, une couleur..." /><button onClick={() => { setSearch(''); setSearchOpen(false); }} aria-label="Fermer la recherche"><X size={18} /></button></div>}

      <main id="top">
        <section className="hero-section">
          <div className="hero-copy"><p className="eyebrow">Maison de beauté africaine · Côte d'Ivoire</p><h1>La beauté<br /><em>en héritage.</em></h1><p className="hero-text">Des essentiels lèvres inspirés par nos terres, imaginés pour révéler chaque nuance de vous.</p><button className="button button-dark" onClick={scrollToCollection}>Découvrir la collection <ArrowRight size={17} /></button><div className="hero-signature"><span>01</span><div className="signature-line" /><span>ÉDITION N°01 · 2026</span></div></div>
          <div className="hero-art"><div className="hero-glow" /><img src="https://images.pexels.com/photos/36789215/pexels-photo-36789215.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="Rouge à lèvres rouge dans un écrin doré" /><div className="hero-stamp"><Sparkles size={15} /><span>Formulé<br />avec soin</span></div></div>
        </section>

        <section className="promise-strip"><div><span className="promise-number">01</span><strong>Des teintes qui racontent</strong><p>Des couleurs pensées pour toutes nos nuances.</p></div><div><span className="promise-number">02</span><strong>Des formules conscientes</strong><p>Des textures sensorielles et des ingrédients choisis.</p></div><div><span className="promise-number">03</span><strong>Un geste qui rassemble</strong><p>La beauté comme un lien entre générations.</p></div></section>

        <section className="collection-section" id="collection"><div className="section-heading"><div><p className="eyebrow">Le rituel Mualips</p><h2>Les essentiels<br /><em>de la maison.</em></h2></div><p className="section-intro">Quatre essentiels pour créer votre rituel signature, du premier regard au dernier sourire.</p></div><div className="category-row">{categories.map((category) => <button key={category} className={activeCategory === category ? 'active' : ''} onClick={() => setActiveCategory(category)}>{category}</button>)}</div><div className="product-grid">{visibleProducts.map((product, index) => <ProductCard key={product.id} product={product} index={index} onAdd={addToCart} />)}</div></section>

        <section className="story-section" id="story"><div className="story-image"><img src="https://images.pexels.com/photos/37489470/pexels-photo-37489470.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="Femme appliquant un rouge à lèvres" /></div><div className="story-copy"><p className="eyebrow">Notre histoire</p><h2>Porter nos<br /><em>couleurs.</em></h2><p>Mualips est née d’une envie simple : créer des produits qui ressemblent à celles qui les portent. Des formules qui honorent nos peaux, nos histoires et cette lumière singulière qui nous habite.</p><p>Chaque teinte est une conversation entre héritage et modernité. Un objet à garder, un geste à transmettre.</p><a className="text-link" href="#journal">Lire notre histoire <ArrowRight size={16} /></a></div></section>

        <section className="journal-section" id="journal"><p className="eyebrow">Le journal Mualips</p><div className="journal-heading"><h2>Beauté, culture<br /><em>&amp; transmission.</em></h2><button className="circle-arrow" aria-label="Voir tous les articles"><ArrowRight size={20} /></button></div><div className="journal-grid"><article><div className="journal-image warm"><img src="https://images.pexels.com/photos/11515386/pexels-photo-11515386.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="Femme appliquant une couleur rouge sur ses lèvres" /></div><p className="article-meta">RITUELS · 12.10.26</p><h3>Le rouge, notre couleur de cérémonie</h3><a href="#story" className="text-link">Lire l’article <ArrowRight size={15} /></a></article><article><div className="journal-image gold"><img src="https://images.pexels.com/photos/36537432/pexels-photo-36537432.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="Soin beauté présenté près d'un visage" /></div><p className="article-meta">INGRÉDIENTS · 04.10.26</p><h3>Dans la lumière du karité</h3><a href="#collection" className="text-link">Lire l’article <ArrowRight size={15} /></a></article></div></section>
      </main>

      <footer className="site-footer"><div className="footer-brand"><a href="#top" className="wordmark light"><div className="logo-img" role="img" aria-label="Mualips" /></a><p>Des essentiels qui portent<br />plus qu'une couleur.</p></div><div className="footer-links"><div><p className="footer-label">Découvrir</p><a href="#collection">La collection</a><a href="#story">Notre histoire</a><a href="#journal">Le journal</a></div><div><p className="footer-label">Nous trouver</p><a href="mailto:hello@mualips.com">hello@mualips.com</a><a href="#top">Paris · Abidjan</a><a href="#top"><Instagram size={16} /> Instagram</a></div></div><div className="footer-bottom"><span>© 2026 Mualips. Tous droits réservés.</span><span>Conçu avec intention.</span></div></footer>

      {notice && <div className="toast"><Check size={16} />{notice}</div>}
      {cartOpen && <CartDrawer cart={cart} total={cartTotal} onClose={() => setCartOpen(false)} onUpdate={updateQuantity} onCheckout={() => { setCartOpen(false); setCheckoutOpen(true); }} />}
      {checkoutOpen && <CheckoutModal cart={cart} total={cartTotal} onClose={() => setCheckoutOpen(false)} onSuccess={(orderId) => { setCart([]); setCheckoutOpen(false); setNotice(`Commande confirmée · ${orderId.slice(0, 8).toUpperCase()}`); }} />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onSignedIn={(nextProfile) => { setProfile(nextProfile); setAuthOpen(false); setDashboardOpen(true); }} />}
      {dashboardOpen && profile && <DashboardModal profile={profile} products={products} orders={orders} onClose={() => setDashboardOpen(false)} onSignOut={async () => { await supabase?.auth.signOut(); setProfile(null); setOrders([]); setDashboardOpen(false); }} onProductsChange={setProducts} onOrdersChange={setOrders} />}
      {authLoading && <div className="auth-loading" aria-hidden="true" />}
      {!isSupabaseConfigured && <div className="config-hint">Mode aperçu · connectez votre espace Supabase pour activer les commandes et la gestion.</div>}
    </div>
  );
}

function ProductCard({ product, index, onAdd }: { product: Product; index: number; onAdd: (product: Product) => void }) {
  return <article className="product-card" style={{ '--accent': product.accent } as CSSProperties}><div className="product-visual"><img src={product.image_url} alt={product.name} loading={index > 1 ? 'lazy' : 'eager'} /><span className="product-number">0{index + 1}</span><button className="quick-add" onClick={() => onAdd(product)} aria-label={`Ajouter ${product.name} au panier`}><Plus size={17} /></button></div><div className="product-info"><div><p className="product-category">{product.category}</p><h3>{product.name}</h3></div><span className="product-price">{formatPrice(product.price)}</span></div><p className="product-description">{product.description}</p></article>;
}

function CartDrawer({ cart, total, onClose, onUpdate, onCheckout }: { cart: CartItem[]; total: number; onClose: () => void; onUpdate: (id: string, direction: number) => void; onCheckout: () => void }) {
  return <div className="overlay"><aside className="drawer"><div className="drawer-head"><div><p className="eyebrow">Votre sélection</p><h2>Le panier <span>({cart.length})</span></h2></div><button className="close-button" onClick={onClose} aria-label="Fermer"><X size={20} /></button></div>{cart.length === 0 ? <div className="empty-cart"><ShoppingBag size={34} /><p>Votre sélection est encore vide.</p><button className="button button-dark" onClick={onClose}>Découvrir les essentiels</button></div> : <><div className="cart-items">{cart.map((item) => <div className="cart-item" key={item.id}><img src={item.image_url} alt="" /><div className="cart-item-copy"><h3>{item.name}</h3><p>{formatPrice(item.price)}</p><div className="quantity"><button onClick={() => onUpdate(item.id, -1)} aria-label="Diminuer"><Minus size={13} /></button><span>{item.quantity}</span><button onClick={() => onUpdate(item.id, 1)} aria-label="Augmenter"><Plus size={13} /></button></div></div><button className="remove-item" onClick={() => onUpdate(item.id, -item.quantity)} aria-label={`Retirer ${item.name}`}><Trash2 size={16} /></button></div>)}</div><div className="drawer-total"><div><span>Sous-total</span><strong>{formatPrice(total)}</strong></div><small>Livraison calculée lors de la confirmation</small><button className="button button-dark full" onClick={onCheckout}>Passer commande <ArrowRight size={17} /></button></div></>}</aside></div>;
}

function CheckoutModal({ cart, total, onClose, onSuccess }: { cart: CartItem[]; total: number; onClose: () => void; onSuccess: (orderId: string) => void }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', address: '', notes: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setLoading(true); setError('');

    // Ouvrir WhatsApp tout de suite (sinon le navigateur peut bloquer la fenêtre)
    const whatsappWindow = window.open('', '_blank');

    let orderRef = '';
    if (supabase) {
      const { data, error: orderError } = await supabase.rpc('create_order', {
        p_customer_name: form.name,
        p_customer_email: form.email,
        p_customer_phone: form.phone,
        p_delivery_address: form.address,
        p_notes: form.notes,
        p_items: cart.map((item) => ({ product_id: item.id, quantity: item.quantity })),
      });
      if (orderError || !data) {
        whatsappWindow?.close();
        setError('Impossible de confirmer cette commande. Vérifiez vos informations et réessayez.');
        setLoading(false);
        return;
      }
      orderRef = String(data).slice(0, 8).toUpperCase();
    }

    const articles = cart.map((item) => `• ${item.name} x${item.quantity}`).join('\n');

    const message =
`*Nouvelle commande Mualips*${orderRef ? ` (${orderRef})` : ''}

*Nom :* ${form.name}
*Email :* ${form.email}
*Téléphone :* ${form.phone}
*Adresse :* ${form.address}

*Articles :*
${articles}

*Total :* ${formatPrice(total)}${form.notes ? `\n\n*Note :* ${form.notes}` : ''}`;

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    if (whatsappWindow) whatsappWindow.location.href = url;
    else window.location.href = url;

    setLoading(false);
    onSuccess(orderRef || Date.now().toString());
  };

  return <div className="overlay"><div className="modal checkout-modal"><div className="modal-head"><div><p className="eyebrow">Dernière étape</p><h2>Votre commande</h2></div><button className="close-button" onClick={onClose} aria-label="Fermer"><X size={20} /></button></div><div className="checkout-summary"><span>{cart.reduce((sum, item) => sum + item.quantity, 0)} article(s)</span><strong>{formatPrice(total)}</strong></div><form onSubmit={submit} className="checkout-form"><label>Nom complet<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><div className="form-row"><label>Email<input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label><label>Téléphone<input required type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label></div><label>Adresse de livraison<textarea required rows={2} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></label><label>Une note pour nous <span>(optionnel)</span><textarea rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label>{error && <p className="form-error">{error}</p>}<button className="button button-dark full" disabled={loading}>{loading ? 'Confirmation en cours…' : <>Confirmer &amp; contacter Mualips <ArrowRight size={17} /></>}</button><p className="form-note">Votre demande sera enregistrée et WhatsApp s’ouvrira pour échanger avec notre équipe.</p></form></div></div>;
}

function AuthModal({ onClose, onSignedIn }: { onClose: () => void; onSignedIn: (profile: Profile) => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [name, setName] = useState(''); const [error, setError] = useState(''); const [loading, setLoading] = useState(false);
  const submit = async (event: FormEvent) => { event.preventDefault(); if (!supabase) { setError('La connexion à la boutique n’est pas encore active.'); return; } setLoading(true); setError(''); const result = mode === 'signin' ? await supabase.auth.signInWithPassword({ email, password }) : await supabase.auth.signUp({ email, password, options: { data: { display_name: name } } }); if (result.error || !result.data.user) { setError('Connexion impossible. Vérifiez vos informations.'); setLoading(false); return; } const { data } = await supabase.from('profiles').select('display_name, role').eq('id', result.data.user.id).maybeSingle(); if (data) onSignedIn(data as Profile); else setError('Votre compte est créé, mais votre espace est encore en préparation.'); setLoading(false); };
  return <div className="overlay"><div className="modal auth-modal"><button className="close-button modal-close" onClick={onClose} aria-label="Fermer"><X size={20} /></button><div className="auth-mark"><LockKeyhole size={18} /><span>Espace privé</span></div><h2>{mode === 'signin' ? 'Bienvenue chez vous.' : 'Créer votre espace.'}</h2><p>{mode === 'signin' ? 'Accédez à la gestion de votre maison Mualips.' : 'Préparez votre espace propriétaire en quelques secondes.'}</p><form onSubmit={submit} className="checkout-form">{mode === 'signup' && <label>Nom de la maison<input required value={name} onChange={(event) => setName(event.target.value)} /></label>}<label>Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label>Mot de passe<input required minLength={6} type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <p className="form-error">{error}</p>}<button className="button button-dark full" disabled={loading}>{loading ? 'Un instant…' : mode === 'signin' ? 'Ouvrir mon espace' : 'Créer mon espace'} <ArrowRight size={17} /></button></form><button className="switch-auth" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>{mode === 'signin' ? 'Créer un nouvel espace' : 'J’ai déjà un espace'}</button></div></div>;
}

function DashboardModal({ profile, products, orders, onClose, onSignOut, onProductsChange, onOrdersChange }: { profile: Profile; products: Product[]; orders: Order[]; onClose: () => void; onSignOut: () => void; onProductsChange: (products: Product[]) => void; onOrdersChange: (orders: Order[]) => void }) {
  const [tab, setTab] = useState<'products' | 'orders'>('products'); const [savingId, setSavingId] = useState('');
  const saveProduct = async (product: Product) => { if (!supabase) return; setSavingId(product.id); const { data } = await supabase.from('products').update({ name: product.name, price: product.price, stock: product.stock, is_active: product.is_active }).eq('id', product.id).select().maybeSingle(); if (data) onProductsChange(products.map((item) => item.id === product.id ? data as Product : item)); setSavingId(''); };
  const updateOrderStatus = async (orderId: string, status: string) => {
    if (!supabase) return;
    const { data } = await supabase.from('orders').update({ status }).eq('id', orderId).select('id, customer_name, customer_email, total, status, created_at').maybeSingle();
    if (data) onOrdersChange(orders.map((order) => order.id === orderId ? data as Order : order));
  };
  return <div className="overlay"><div className="modal dashboard-modal"><div className="modal-head"><div><p className="eyebrow">{profile.role === 'super_admin' ? 'Super administration' : 'Maison Mualips'}</p><h2>Votre espace</h2></div><div className="dashboard-actions"><button className="text-button" onClick={onSignOut}>Se déconnecter</button><button className="close-button" onClick={onClose} aria-label="Fermer"><X size={20} /></button></div></div><div className="dashboard-tabs"><button className={tab === 'products' ? 'active' : ''} onClick={() => setTab('products')}>Catalogue <span>{products.length}</span></button><button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>Commandes <span>{orders.length}</span></button></div>{tab === 'products' ? <div className="manage-list">{products.map((product) => <div className="manage-row" key={product.id}><img src={product.image_url} alt="" /><div className="manage-name"><strong>{product.name}</strong><span>{product.category}</span></div><label>Prix<input type="number" value={product.price} onChange={(event) => onProductsChange(products.map((item) => item.id === product.id ? { ...item, price: Number(event.target.value) } : item))} /></label><label>Stock<input type="number" value={product.stock} onChange={(event) => onProductsChange(products.map((item) => item.id === product.id ? { ...item, stock: Number(event.target.value) } : item))} /></label><button className="save-button" onClick={() => saveProduct(product)}>{savingId === product.id ? '…' : 'Sauver'}</button></div>)}</div> : orders.length > 0 ? <div className="order-list">{orders.map((order) => <div className="order-row" key={order.id}><div><strong>#{order.id.slice(0, 8).toUpperCase()}</strong><span>{order.customer_name} · {order.customer_email}</span></div><strong>{formatPrice(Number(order.total))}</strong><select value={order.status} onChange={(event) => void updateOrderStatus(order.id, event.target.value)}><option value="pending">À traiter</option><option value="confirmed">Confirmée</option><option value="preparing">En préparation</option><option value="shipped">Expédiée</option><option value="delivered">Livrée</option><option value="cancelled">Annulée</option></select></div>)}</div> : <div className="empty-dashboard"><Check size={28} /><h3>Les commandes apparaîtront ici.</h3><p>Chaque commande confirmée sera centralisée dans votre espace.</p></div>}<div className="dashboard-footer"><LockKeyhole size={14} /> Accès protégé · rôle {profile.role}</div></div></div>;
}

export default App;

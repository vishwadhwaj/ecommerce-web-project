import { useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronDown, Heart, Menu, Minus, Plus, Search, ShoppingBag, SlidersHorizontal, X } from 'lucide-react';

const products = [
  { id: 1, name: 'Everyday Ceramic Mug', category: 'Home', price: 28, color: 'Oat', image: 'photo-1514228742587-6b1558fcca3d', tag: 'Bestseller' },
  { id: 2, name: 'Linen Market Tote', category: 'Accessories', price: 42, color: 'Natural', image: 'photo-1590874103328-eac38a683ce7', tag: 'New' },
  { id: 3, name: 'Ribbed Glass Carafe', category: 'Home', price: 36, color: 'Clear', image: 'photo-1513558161293-cdaf765edfd7' },
  { id: 4, name: 'Soft Form Throw', category: 'Textiles', price: 88, color: 'Sage', image: 'photo-1600210492486-724fe5c67fb0', tag: 'Low stock' },
  { id: 5, name: 'Sunday Stoneware Bowl', category: 'Home', price: 34, color: 'Chalk', image: 'photo-1610701596007-11502861dcfa' },
  { id: 6, name: 'Gathered Cotton Apron', category: 'Textiles', price: 58, color: 'Clay', image: 'photo-1600210492486-724fe5c67fb0' },
];
const categories = ['All pieces', 'Home', 'Textiles', 'Accessories'];
const photo = (id, width = 700) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;

function App() {
  const [category, setCategory] = useState('All pieces');
  const [sort, setSort] = useState('Featured');
  const [cart, setCart] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');

  const visible = useMemo(() => {
    let list = products.filter(p => (category === 'All pieces' || p.category === category) && p.name.toLowerCase().includes(query.toLowerCase()));
    if (sort === 'Price: low to high') list = [...list].sort((a,b) => a.price-b.price);
    if (sort === 'Price: high to low') list = [...list].sort((a,b) => b.price-a.price);
    return list;
  }, [category, sort, query]);
  const cartCount = cart.reduce((n, item) => n + item.qty, 0);
  const subtotal = cart.reduce((n, item) => n + item.price * item.qty, 0);
  const addToCart = product => { setCart(items => { const found = items.find(i => i.id === product.id); return found ? items.map(i => i.id === product.id ? {...i, qty: i.qty + 1} : i) : [...items, {...product, qty: 1}]; }); setToast(`${product.name} added to bag`); setTimeout(() => setToast(''), 2300); };
  const changeQty = (id, delta) => setCart(items => items.map(i => i.id === id ? {...i, qty: i.qty + delta} : i).filter(i => i.qty > 0));
  const toggleFavorite = id => setFavorites(f => f.includes(id) ? f.filter(x => x !== id) : [...f, id]);

  return <>
    <div className="announcement">A slower kind of shopping. <span>Complimentary shipping on orders over $75</span> <ArrowRight size={13}/></div>
    <header className="header">
      <button className="icon-btn mobile-menu" aria-label="Open menu" onClick={() => setMobileOpen(!mobileOpen)}><Menu size={21}/></button>
      <nav className={`nav ${mobileOpen ? 'nav-open' : ''}`}><a href="#shop" onClick={() => {setCategory('All pieces'); setMobileOpen(false)}}>Shop all</a><a href="#shop" onClick={() => {setCategory('Home'); setMobileOpen(false)}}>Home</a><a href="#shop" onClick={() => {setCategory('Textiles'); setMobileOpen(false)}}>Textiles</a><a href="#story" onClick={() => setMobileOpen(false)}>Our story</a></nav>
      <a className="wordmark" href="#top">morrow<span>®</span></a>
      <div className="header-actions"><button className="icon-btn search-toggle" aria-label="Search" onClick={() => setSearchOpen(!searchOpen)}><Search size={19}/></button><button className="bag-button" onClick={() => setCartOpen(true)}>Bag <span>({cartCount})</span><ShoppingBag size={18}/></button></div>
    </header>
    {searchOpen && <div className="search-bar"><Search size={18}/><input autoFocus placeholder="Search thoughtful things..." value={query} onChange={e => {setQuery(e.target.value); document.getElementById('shop')?.scrollIntoView({behavior:'smooth'})}}/><button className="icon-btn" onClick={() => {setSearchOpen(false); setQuery('')}}><X size={18}/></button></div>}

    <main id="top">
      <section className="hero">
        <img className="hero-image" src={photo('photo-1616486338812-3dadae4b4ace', 1800)} alt="Sunlit, thoughtfully arranged living room" />
        <div className="hero-overlay"></div>
        <div className="hero-copy"><div className="eyebrow light"><span className="dot"></span> OBJECTS FOR SLOWER DAYS</div><h1>A little more<br/><em>intentional.</em></h1><p>Everyday things, made thoughtfully.<br/>Chosen to be lived with and loved for longer.</p><a className="button button-light" href="#shop">Explore the collection <ArrowRight size={16}/></a></div>
        <div className="hero-note"><span>01 / 03</span><span>THE EVERYDAY EDIT</span><ArrowDown size={15}/></div>
      </section>

      <section className="intro" id="story"><div className="eyebrow"><span className="dot"></span> LESS, BUT BETTER</div><p>We believe the things we keep close should make everyday feel a little more <em>considered.</em></p><a href="#shop">A note from us <ArrowUpRight size={15}/></a></section>

      <section className="shop" id="shop">
        <div className="section-heading"><div><div className="eyebrow"><span className="dot"></span> THE MORROW EDIT</div><h2>Good things, <em>every day.</em></h2></div><p>Useful, beautiful, and made to stay.<br/>Meet your new everyday favourites.</p></div>
        <div className="toolbar"><div className="category-list">{categories.map(c => <button key={c} className={category === c ? 'active' : ''} onClick={() => setCategory(c)}>{c}</button>)}</div><label className="sort-control"><SlidersHorizontal size={14}/><span>Sort</span><select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort products"><option>Featured</option><option>Price: low to high</option><option>Price: high to low</option></select><ChevronDown size={13}/></label></div>
        <div className="product-grid">{visible.map((product, index) => <article className="product-card" key={product.id} style={{'--delay':`${index * 70}ms`}}>
          <div className="product-image-wrap"><img src={photo(product.image)} alt={product.name} loading="lazy"/>{product.tag && <span className="product-tag">{product.tag}</span>}<button className={`favorite ${favorites.includes(product.id) ? 'favorited' : ''}`} aria-label={`${favorites.includes(product.id) ? 'Remove' : 'Add'} ${product.name} ${favorites.includes(product.id) ? 'from' : 'to'} favorites`} onClick={() => toggleFavorite(product.id)}><Heart size={17} fill={favorites.includes(product.id) ? 'currentColor' : 'none'}/></button><button className="quick-add" onClick={() => addToCart(product)}>Quick add <Plus size={15}/></button></div>
          <div className="product-info"><div><h3>{product.name}</h3><span>{product.color} · {product.category}</span></div><strong>${product.price}</strong></div>
        </article>)}</div>
        {visible.length === 0 && <div className="empty-results">No pieces found. Try another search.</div>}
        <a className="text-link" href="#shop">Discover all pieces <ArrowRight size={15}/></a>
      </section>

      <section className="quote-banner"><img src={photo('photo-1600210492486-724fe5c67fb0', 1600)} alt="Warm, natural materials in a quiet home"/><div><span className="eyebrow light">A NOTE ON MAKING</span><p>“Buy less. Choose well.<br/><em>Make it last.”</em></p><span className="quote-credit">— VIVIENNE WESTWOOD</span></div></section>
      <section className="newsletter"><div className="eyebrow"><span className="dot"></span> A LITTLE LETTER</div><h2>Good things, <em>occasionally.</em></h2><p>Notes on living well, new arrivals, and the odd thing we love.</p><form onSubmit={e => {e.preventDefault(); setToast('You’re on the list. See you soon!'); e.currentTarget.reset(); setTimeout(() => setToast(''), 2600)}}><input type="email" placeholder="Your email address" required aria-label="Email address"/><button aria-label="Subscribe"><ArrowRight size={18}/></button></form><span className="fine-print">By signing up, you agree to receive the occasional note from us.</span></section>
    </main>
    <footer><a className="wordmark footer-mark" href="#top">morrow<span>®</span></a><span>Thoughtful things for everyday living.</span><span>© 2025 Morrow Studio</span></footer>

    {cartOpen && <div className="drawer-backdrop" onClick={e => {if(e.target === e.currentTarget) setCartOpen(false)}}><aside className="cart-drawer"><div className="drawer-head"><div><span className="eyebrow">YOUR BAG</span><h2>A few good things <span>({cartCount})</span></h2></div><button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close bag"><X size={20}/></button></div>{cart.length === 0 ? <div className="cart-empty"><ShoppingBag size={26}/><p>Your bag is waiting for something lovely.</p><button onClick={() => setCartOpen(false)}>Keep browsing <ArrowRight size={15}/></button></div> : <><div className="cart-items">{cart.map(item => <div className="cart-item" key={item.id}><img src={photo(item.image, 200)} alt=""/><div className="cart-item-info"><h3>{item.name}</h3><span>{item.color}</span><div className="quantity"><button onClick={() => changeQty(item.id, -1)} aria-label="Decrease quantity"><Minus size={13}/></button><span>{item.qty}</span><button onClick={() => changeQty(item.id, 1)} aria-label="Increase quantity"><Plus size={13}/></button></div></div><strong>${item.price * item.qty}</strong></div>)}</div><div className="cart-summary"><div><span>Subtotal</span><strong>${subtotal}</strong></div><p>Shipping and taxes calculated at checkout.</p><button className="checkout" onClick={() => setToast('Checkout is ready for your next step.')}>Continue to checkout <ArrowRight size={16}/></button><span className="secure"><Check size={13}/> Thoughtfully packed, always.</span></div></>}</aside></div>}
    {toast && <div className="toast"><Check size={16}/>{toast}</div>}
  </>;
}

export default App;

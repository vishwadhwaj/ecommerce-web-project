import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Home,
  LayoutGrid,
  Menu,
  Minus,
  Plus,
  Search,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide-react";
import {
  categories,
  photo,
  products as starterProducts,
} from "./data/products.js";
import ProductCard from "./components/ProductCard.jsx";
import CheckoutModal from "./components/CheckoutModal.jsx";
import ProfileModal from "./components/ProfileModal.jsx";
import { apiRequest } from "./lib/api.js";

const categoryIcons = {
  "All pieces": LayoutGrid,
  Home,
  Textiles: Shirt,
  Accessories: ShoppingBag,
};

function readStored(key, fallback) {
  try {
    const value = window.localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function App({ user, onLogout, onUserUpdate }) {
  const cartStorageKey = `morrow-cart-${user.id}`;
  const favoritesStorageKey = `morrow-favorites-${user.id}`;
  const [category, setCategory] = useState("All pieces");
  const [offerIndex, setOfferIndex] = useState(0);
  const [offerPaused, setOfferPaused] = useState(false);
  const [sort, setSort] = useState("Featured");
  const [products, setProducts] = useState(starterProducts);
  const [cart, setCart] = useState(() => readStored(cartStorageKey, []));
  const [favorites, setFavorites] = useState(() =>
    readStored(favoritesStorageKey, []),
  );
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const visitLogged = useRef(false);
  const searchTerm = query.trim();
  const isSearchResults = searchTerm.length > 0;

  useEffect(() => {
    window.localStorage.setItem(cartStorageKey, JSON.stringify(cart));
  }, [cart, cartStorageKey]);

  useEffect(() => {
    window.localStorage.setItem(favoritesStorageKey, JSON.stringify(favorites));
  }, [favorites, favoritesStorageKey]);

  useEffect(() => {
    const loadProducts = (showError = false) => {
      apiRequest("/products")
        .then(setProducts)
        .catch((error) => {
          if (showError) setToast(`${error.message} Showing sample products.`);
        });
    };

    loadProducts(true);
    const refreshInterval = window.setInterval(() => loadProducts(), 15000);
    const refreshOnFocus = () => loadProducts();
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      window.clearInterval(refreshInterval);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, []);

  useEffect(() => {
    if (user?.role !== "buyer" || visitLogged.current) return;
    visitLogged.current = true;
    apiRequest("/visits", { method: "POST", body: "{}" }).catch(() => {});
  }, [user]);

  useEffect(() => {
    const closeOverlays = (event) => {
      if (event.key !== "Escape") return;
      setCartOpen(false);
      setCheckoutOpen(false);
      setProfileOpen(false);
      setSearchOpen(false);
      setMobileOpen(false);
    };
    window.addEventListener("keydown", closeOverlays);
    return () => window.removeEventListener("keydown", closeOverlays);
  }, []);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    let list = products.filter(
      (p) =>
        (category === "All pieces" || p.category === category) &&
        [p.name, p.category, p.color].some((value) =>
          value.toLowerCase().includes(term),
        ),
    );
    if (sort === "Price: low to high")
      list = [...list].sort((a, b) => a.price - b.price);
    if (sort === "Price: high to low")
      list = [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [category, sort, query, products]);
  const offerSlides = useMemo(() => {
    if (products.length === 0) return [];
    const shippingProduct = products.reduce(
      (best, product) =>
        Number(product.price) > Number(best.price) ? product : best,
      products[0],
    );
    const underForty = products.filter(
      (product) => Number(product.price) <= 40,
    );
    const affordableProduct =
      underForty[0] ||
      products.reduce(
        (best, product) =>
          Number(product.price) < Number(best.price) ? product : best,
        products[0],
      );
    const newProduct =
      products.find(
        (product) => String(product.tag || "").toLowerCase() === "new",
      ) ||
      products[1] ||
      products[0];
    const qualifiesForShipping = Number(shippingProduct.price) >= 75;
    const hasNewArrival = String(newProduct.tag || "").toLowerCase() === "new";

    return [
      {
        label: qualifiesForShipping
          ? "COMPLIMENTARY SHIPPING"
          : "A LITTLE EXTRA",
        title: qualifiesForShipping
          ? "A favorite that ships on us."
          : "A little extra for your next order.",
        copy: qualifiesForShipping
          ? `${shippingProduct.name} already qualifies for complimentary shipping. It’s one less thing to think about.`
          : "Enjoy complimentary shipping when your order reaches $75.",
        product: shippingProduct,
      },
      {
        label:
          Number(affordableProduct.price) <= 40
            ? "A THOUGHTFUL FIND UNDER $40"
            : "THE EVERYDAY EDIT",
        title: "Small rituals, lovely things.",
        copy:
          Number(affordableProduct.price) <= 40
            ? `${affordableProduct.name} is a considered little favorite at $${Number(affordableProduct.price).toFixed(2)}.`
            : `Meet ${affordableProduct.name}, one of our everyday favorites.`,
        product: affordableProduct,
      },
      {
        label: hasNewArrival
          ? "JUST ARRIVED"
          : String(newProduct.tag || "FEATURED PIECE").toUpperCase(),
        title: hasNewArrival
          ? "A fresh find for the everyday."
          : "Made to become a favorite.",
        copy: `${newProduct.name} brings a little more intention to the everyday.`,
        product: newProduct,
      },
    ];
  }, [products]);
  const activeOffer = offerSlides[offerIndex];

  useEffect(() => {
    if (
      isSearchResults ||
      offerPaused ||
      offerSlides.length < 2 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const timer = window.setInterval(() => {
      setOfferIndex((index) => (index + 1) % offerSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isSearchResults, offerPaused, offerSlides.length]);

  const cartCount = cart.reduce((n, item) => n + item.qty, 0);
  const subtotal = cart.reduce((n, item) => n + item.price * item.qty, 0);
  const shippingProgress = Math.min((subtotal / 75) * 100, 100);
  const shippingMessage =
    subtotal >= 75
      ? "You unlocked complimentary shipping."
      : `You’re $${75 - subtotal} away from complimentary shipping.`;
  const addToCart = (product) => {
    setCart((items) => {
      const found = items.find((i) => i.id === product.id);
      return found
        ? items.map((i) => (i.id === product.id ? { ...i, qty: i.qty + 1 } : i))
        : [...items, { ...product, qty: 1 }];
    });
    setToast(`${product.name} added to bag`);
    setTimeout(() => setToast(""), 2300);
  };
  const changeQty = (id, delta) =>
    setCart((items) =>
      items
        .map((i) => (i.id === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    );
  const toggleFavorite = (id) =>
    setFavorites((f) =>
      f.includes(id) ? f.filter((x) => x !== id) : [...f, id],
    );
  const startCheckout = () => {
    setCartOpen(false);
    setCheckoutOpen(true);
  };
  const browseOffer = (product) => {
    setCategory(product.category);
    setQuery("");
    setSearchOpen(false);
    document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
  };
  const completeOrder = async (customer) => {
    const result = await apiRequest("/orders", {
      method: "POST",
      body: JSON.stringify({
        customer,
        items: cart.map((item) => ({ productId: item.id, quantity: item.qty })),
      }),
    });
    setCart([]);
    return result.order;
  };

  return (
    <>
      <div className="announcement">
        A slower kind of shopping.{" "}
        <span>Complimentary shipping on orders over $75</span>{" "}
        <ArrowRight size={13} />
      </div>
      <div className="buyer-header-sticky">
        <header className="header">
          <button
            className="icon-btn mobile-menu"
            aria-label="Open menu"
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            <Menu size={21} />
          </button>
          <nav className={`nav ${mobileOpen ? "nav-open" : ""}`}>
            <a
              href="#top"
              onClick={() => {
                setCategory("All pieces");
                setQuery("");
                setSearchOpen(false);
                setMobileOpen(false);
              }}
            >
              Home
            </a>
            <a
              href="#story"
              onClick={() => {
                setCategory("All pieces");
                setQuery("");
                setSearchOpen(false);
                setMobileOpen(false);
              }}
            >
              Our story
            </a>
          </nav>
          <a className="wordmark" href="#top">
            morrow<span>®</span>
          </a>
          <div className="header-actions">
            <button
              className="header-user"
              onClick={() => setProfileOpen(true)}
              aria-label="Open profile"
            >
              <UserRound size={15} />
              <span>Hi, {user.name.split(" ")[0]}</span>
            </button>
            <button className="signout-button" onClick={onLogout}>
              Sign out
            </button>
            <button
              className="icon-btn search-toggle"
              aria-label="Search"
              onClick={() => setSearchOpen(!searchOpen)}
            >
              <Search size={19} />
            </button>
            <button className="bag-button" onClick={() => setCartOpen(true)}>
              Bag <span>({cartCount})</span>
              <ShoppingBag size={18} />
            </button>
          </div>
        </header>
        {searchOpen && (
          <div className="search-bar">
            <Search size={18} />
            <input
              autoFocus
              aria-label="Search products"
              placeholder="Search thoughtful things..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                document
                  .getElementById("shop")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
            />
            <button
              className="icon-btn"
              aria-label="Clear search"
              onClick={() => {
                setSearchOpen(false);
                setQuery("");
              }}
            >
              <X size={18} />
            </button>
          </div>
        )}
      </div>

      <main id="top">
        {!isSearchResults && (
          <section className="hero">
            <img
              className="hero-image"
              src={photo("photo-1616486338812-3dadae4b4ace", 1800)}
              alt="Sunlit, thoughtfully arranged living room"
            />
            <div className="hero-overlay"></div>
            <div className="hero-copy">
              <div className="eyebrow light">
                <span className="dot"></span> OBJECTS FOR SLOWER DAYS
              </div>
              <h1>
                A little more
                <br />
                <em>intentional.</em>
              </h1>
              <p>
                Everyday things, made thoughtfully.
                <br />
                Chosen to be lived with and loved for longer.
              </p>
              <a className="button button-light" href="#shop">
                Explore the collection <ArrowRight size={16} />
              </a>
            </div>
            <div className="hero-note">
              <span>01 / 03</span>
              <span>THE EVERYDAY EDIT</span>
              <ArrowDown size={15} />
            </div>
          </section>
        )}

        {!isSearchResults && activeOffer && (
          <section
            className="offer-carousel"
            aria-label="Featured product offers"
            onMouseEnter={() => setOfferPaused(true)}
            onMouseLeave={() => setOfferPaused(false)}
            onFocus={() => setOfferPaused(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setOfferPaused(false);
            }}
          >
            <div className="offer-carousel-heading">
              <div>
                <span className="eyebrow">
                  <span className="dot" /> A LITTLE SOMETHING EXTRA
                </span>
                <h2>
                  Good things, <em>good offers.</em>
                </h2>
              </div>
              <div className="offer-controls">
                <button
                  onClick={() =>
                    setOfferIndex(
                      (index) =>
                        (index - 1 + offerSlides.length) % offerSlides.length,
                    )
                  }
                  aria-label="Previous offer"
                >
                  <ChevronLeft size={17} />
                </button>
                <span aria-live="polite">
                  {offerIndex + 1} / {offerSlides.length}
                </span>
                <button
                  onClick={() =>
                    setOfferIndex((index) => (index + 1) % offerSlides.length)
                  }
                  aria-label="Next offer"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
            <article
              className="offer-slide"
              aria-roledescription="slide"
              aria-label={`Offer ${offerIndex + 1} of ${offerSlides.length}`}
            >
              <div className="offer-copy">
                <span className="offer-label">{activeOffer.label}</span>
                <h3>{activeOffer.title}</h3>
                <p>{activeOffer.copy}</p>
                <button
                  className="offer-cta"
                  onClick={() => browseOffer(activeOffer.product)}
                >
                  Explore {activeOffer.product.name} <ArrowRight size={15} />
                </button>
              </div>
              <div className="offer-product">
                <img
                  src={photo(activeOffer.product.image, 900)}
                  alt={activeOffer.product.name}
                />
                <div className="offer-product-caption">
                  <span>
                    {activeOffer.product.category} · {activeOffer.product.color}
                  </span>
                  <strong>{activeOffer.product.name}</strong>
                  <b>${Number(activeOffer.product.price).toFixed(2)}</b>
                </div>
              </div>
            </article>
            <div
              className="offer-dots"
              role="group"
              aria-label="Choose an offer"
            >
              {offerSlides.map((slide, index) => (
                <button
                  key={`${slide.label}-${index}`}
                  className={index === offerIndex ? "active" : ""}
                  aria-label={`Show offer ${index + 1}`}
                  aria-pressed={index === offerIndex}
                  onClick={() => setOfferIndex(index)}
                />
              ))}
            </div>
          </section>
        )}

        {!isSearchResults && (
          <section className="intro" id="story">
            <div className="eyebrow">
              <span className="dot"></span> LESS, BUT BETTER
            </div>
            <p>
              We believe the things we keep close should make everyday feel a
              little more <em>considered.</em>
            </p>
            <a href="#shop">
              A note from us <ArrowUpRight size={15} />
            </a>
          </section>
        )}

        <section
          className={`shop ${isSearchResults ? "search-mode" : ""}`}
          id="shop"
        >
          <div className="section-heading">
            <div>
              <div className="eyebrow">
                <span className="dot"></span>
                {isSearchResults ? "SEARCH RESULTS" : "THE MORROW EDIT"}
              </div>
              <h2>
                {isSearchResults ? (
                  <>
                    Results for <em>“{searchTerm}”</em>
                  </>
                ) : (
                  <>
                    Good things, <em>every day.</em>
                  </>
                )}
              </h2>
            </div>
            {!isSearchResults && (
              <p>
                Useful, beautiful, and made to stay.
                <br />
                Meet your new everyday favourites.
              </p>
            )}
          </div>
          <div className="toolbar">
            <div className="category-filter">
              <span className="category-filter-label">Filter by category</span>
              <div
                className="category-list"
                role="group"
                aria-label="Filter products by category"
              >
                {categories.map((c) => {
                  const Icon = categoryIcons[c];
                  return (
                    <button
                      key={c}
                      className={category === c ? "active" : ""}
                      aria-pressed={category === c}
                      onClick={() => setCategory(c)}
                    >
                      <Icon size={14} strokeWidth={1.7} aria-hidden="true" />
                      <span>{c}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="sort-control">
              <SlidersHorizontal size={14} />
              <span>Sort</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Sort products"
              >
                <option>Featured</option>
                <option>Price: low to high</option>
                <option>Price: high to low</option>
              </select>
              <ChevronDown size={13} />
            </label>
          </div>
          <p className="result-count" aria-live="polite">
            {visible.length} {visible.length === 1 ? "piece" : "pieces"}
          </p>
          <div className="product-grid">
            {visible.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                index={index}
                isFavorite={favorites.includes(product.id)}
                onToggleFavorite={toggleFavorite}
                onAddToCart={addToCart}
              />
            ))}
          </div>
          {visible.length === 0 && (
            <div className="empty-results">
              <p>No pieces found. Try another search.</p>
              {query && (
                <button onClick={() => setQuery("")}>Clear search</button>
              )}
            </div>
          )}
          <a className="text-link" href="#shop">
            Discover all pieces <ArrowRight size={15} />
          </a>
        </section>

        {!isSearchResults && (
          <>
            <section className="quote-banner">
              <img
                src={photo("photo-1600210492486-724fe5c67fb0", 1600)}
                alt="Warm, natural materials in a quiet home"
              />
              <div>
                <span className="eyebrow light">A NOTE ON MAKING</span>
                <p>
                  “Buy less. Choose well.
                  <br />
                  <em>Make it last.”</em>
                </p>
                <span className="quote-credit">— VIVIENNE WESTWOOD</span>
              </div>
            </section>
            <section className="newsletter">
              <div className="eyebrow">
                <span className="dot"></span> A LITTLE LETTER
              </div>
              <h2>
                Good things, <em>occasionally.</em>
              </h2>
              <p>
                Notes on living well, new arrivals, and the odd thing we love.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setToast("You’re on the list. See you soon!");
                  e.currentTarget.reset();
                  setTimeout(() => setToast(""), 2600);
                }}
              >
                <input
                  type="email"
                  placeholder="Your email address"
                  required
                  aria-label="Email address"
                />
                <button aria-label="Subscribe">
                  <ArrowRight size={18} />
                </button>
              </form>
              <span className="fine-print">
                By signing up, you agree to receive the occasional note from us.
              </span>
            </section>
          </>
        )}
      </main>
      {!isSearchResults && (
        <footer>
          <a className="wordmark footer-mark" href="#top">
            morrow<span>®</span>
          </a>
          <span>Thoughtful things for everyday living.</span>
          <span>© 2025 Morrow Studio</span>
        </footer>
      )}

      {cartOpen && (
        <div
          className="drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCartOpen(false);
          }}
        >
          <aside className="cart-drawer">
            <div className="drawer-head">
              <div>
                <span className="eyebrow">YOUR BAG</span>
                <h2>
                  A few good things <span>({cartCount})</span>
                </h2>
              </div>
              <button
                className="icon-btn"
                onClick={() => setCartOpen(false)}
                aria-label="Close bag"
              >
                <X size={20} />
              </button>
            </div>
            {cart.length === 0 ? (
              <div className="cart-empty">
                <ShoppingBag size={26} />
                <p>Your bag is waiting for something lovely.</p>
                <button onClick={() => setCartOpen(false)}>
                  Keep browsing <ArrowRight size={15} />
                </button>
              </div>
            ) : (
              <>
                <div className="cart-items">
                  {cart.map((item) => (
                    <div className="cart-item" key={item.id}>
                      <img src={photo(item.image, 200)} alt="" />
                      <div className="cart-item-info">
                        <h3>{item.name}</h3>
                        <span>{item.color}</span>
                        <div className="quantity">
                          <button
                            onClick={() => changeQty(item.id, -1)}
                            aria-label="Decrease quantity"
                          >
                            <Minus size={13} />
                          </button>
                          <span>{item.qty}</span>
                          <button
                            onClick={() => changeQty(item.id, 1)}
                            aria-label="Increase quantity"
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </div>
                      <strong>${item.price * item.qty}</strong>
                    </div>
                  ))}
                </div>
                <div className="cart-summary">
                  <div>
                    <span>Subtotal</span>
                    <strong>${subtotal}</strong>
                  </div>
                  <div className="shipping-progress">
                    <p>{shippingMessage}</p>
                    <div
                      className="shipping-track"
                      role="progressbar"
                      aria-label="Progress toward complimentary shipping"
                      aria-valuemin="0"
                      aria-valuemax="75"
                      aria-valuenow={Math.min(subtotal, 75)}
                    >
                      <span style={{ width: `${shippingProgress}%` }} />
                    </div>
                  </div>
                  <p>Shipping and taxes calculated at checkout.</p>
                  <button className="checkout" onClick={startCheckout}>
                    Continue to checkout <ArrowRight size={16} />
                  </button>
                  <span className="secure">
                    <Check size={13} /> Thoughtfully packed, always.
                  </span>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
      {checkoutOpen && (
        <CheckoutModal
          total={subtotal}
          onClose={() => setCheckoutOpen(false)}
          onComplete={completeOrder}
        />
      )}
      {profileOpen && (
        <ProfileModal
          user={user}
          products={products}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          onAddToCart={addToCart}
          onProductsUpdate={setProducts}
          onClose={() => setProfileOpen(false)}
          onUserUpdate={onUserUpdate}
        />
      )}
      {toast && (
        <div className="toast">
          <Check size={16} />
          {toast}
        </div>
      )}
    </>
  );
}

export default App;

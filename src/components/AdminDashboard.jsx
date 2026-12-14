import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, Box, ClipboardList, LogOut, Pencil, Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import { categories, photo } from '../data/products.js';
import { apiRequest } from '../lib/api.js';

const emptyProduct = { name: '', category: 'Home', price: '', color: '', image: '', tag: '' };

export default function AdminDashboard({ user, onLogout }) {
  const [view, setView] = useState('products');
  const [products, setProducts] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [buyersLoaded, setBuyersLoaded] = useState(false);
  const [orders, setOrders] = useState([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [draft, setDraft] = useState(emptyProduct);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProducts = useCallback(async () => {
    const result = await apiRequest('/products');
    setProducts(result);
  }, []);

  const loadBuyers = useCallback(async () => {
    const result = await apiRequest('/admin/buyers');
    setBuyers(result);
    setBuyersLoaded(true);
  }, []);

  const loadOrders = useCallback(async () => {
    const result = await apiRequest('/admin/orders');
    setOrders(result);
    setOrdersLoaded(true);
  }, []);

  useEffect(() => {
    loadProducts()
      .catch(requestError => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [loadProducts]);

  useEffect(() => {
    loadBuyers().catch(requestError => setError(requestError.message));
  }, [loadBuyers]);

  useEffect(() => {
    loadOrders().catch(requestError => setError(requestError.message));
  }, [loadOrders]);

  useEffect(() => {
    if (view === 'buyers') {
      setLoading(true);
      loadBuyers()
        .catch(requestError => setError(requestError.message))
        .finally(() => setLoading(false));
      return;
    }
    if (view !== 'orders') return;
    setLoading(true);
    loadOrders()
      .catch(requestError => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [view, loadBuyers, loadOrders]);

  const updateDraft = event => setDraft(current => ({ ...current, [event.target.name]: event.target.value }));

  const editProduct = product => {
    setEditingId(product.id);
    setDraft({
      name: product.name,
      category: product.category,
      price: String(product.price),
      color: product.color,
      image: product.image,
      tag: product.tag || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setEditingId(null);
    setDraft(emptyProduct);
  };

  const saveProduct = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const payload = { ...draft, price: Number(draft.price), tag: draft.tag || null };
    try {
      await apiRequest(editingId ? `/admin/products/${editingId}` : '/admin/products', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      await loadProducts();
      setNotice(editingId ? 'Product changes saved.' : 'Product added to the storefront.');
      resetForm();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const removeProduct = async product => {
    if (!window.confirm(`Delete “${product.name}” from the storefront?`)) return;
    setError('');
    setNotice('');
    try {
      await apiRequest(`/admin/products/${product.id}`, { method: 'DELETE' });
      setProducts(items => items.filter(item => item.id !== product.id));
      if (editingId === product.id) resetForm();
      setNotice('Product deleted.');
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      if (view === 'products') await loadProducts();
      else if (view === 'buyers') await loadBuyers();
      else await loadOrders();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return <main className="admin-page">
    <header className="admin-header">
      <a className="wordmark" href="#admin">morrow<span>®</span></a>
      <div className="admin-account"><div><span className="eyebrow">STORE ADMIN</span><strong>{user.name}</strong></div><button onClick={onLogout}><LogOut size={15}/> Sign out</button></div>
    </header>
    <section className="admin-content">
      <div className="admin-title-row"><div><span className="eyebrow"><span className="dot"/> CONTROL ROOM</span><h1>Good morning, {user.name.split(' ')[0]}.</h1><p>Manage your catalog, buyer activity, and orders.</p></div><button className="admin-refresh" onClick={refresh} aria-label="Refresh current view"><RefreshCw size={15}/> Refresh</button></div>
      <nav className="admin-tabs" aria-label="Admin sections">
        <button className={view === 'products' ? 'active' : ''} onClick={() => {setView('products');setError('');setNotice('')}}><Box size={16}/> Products <span>{products.length}</span></button>
        <button className={view === 'buyers' ? 'active' : ''} onClick={() => {setView('buyers');setError('');setNotice('')}}><Users size={16}/> Buyer visits <span>{buyersLoaded ? buyers.length : '…'}</span></button>
        <button className={view === 'orders' ? 'active' : ''} onClick={() => {setView('orders');setError('');setNotice('')}}><ClipboardList size={16}/> Orders <span>{ordersLoaded ? orders.length : '…'}</span></button>
      </nav>
      {error && <p className="admin-alert error" role="alert">{error}</p>}
      {notice && <p className="admin-alert success" role="status">{notice}</p>}

      {view === 'products' && <div className="admin-products-layout">
        <section className="admin-card admin-editor">
          <div className="admin-card-heading"><div><span className="eyebrow">{editingId ? 'EDIT PIECE' : 'ADD A PIECE'}</span><h2>{editingId ? 'Update product' : 'New product'}</h2></div>{editingId && <button className="admin-text-action" onClick={resetForm}>Cancel edit</button>}</div>
          <form className="admin-form" onSubmit={saveProduct}>
            <label>Product name<input name="name" value={draft.name} onChange={updateDraft} required maxLength="120" placeholder="Everyday Ceramic Mug"/></label>
            <div className="admin-form-row"><label>Category<select name="category" value={draft.category} onChange={updateDraft}>{categories.filter(category => category !== 'All pieces').map(category => <option key={category}>{category}</option>)}</select></label><label>Price<input name="price" type="number" min="0" max="100000" step="0.01" value={draft.price} onChange={updateDraft} required placeholder="28"/></label></div>
            <label>Color<input name="color" value={draft.color} onChange={updateDraft} required maxLength="80" placeholder="Oat"/></label>
            <label>Image URL or Unsplash photo ID<input name="image" value={draft.image} onChange={updateDraft} required placeholder="photo-1514228742587-6b1558fcca3d"/></label>
            <label>Badge <span className="optional-label">(optional)</span><input name="tag" value={draft.tag} onChange={updateDraft} maxLength="40" placeholder="New, Bestseller…"/></label>
            <button className="admin-primary" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save changes' : 'Add product'} {editingId ? <CheckMark/> : <Plus size={15}/>}</button>
          </form>
        </section>
        <section className="admin-card admin-list-card"><div className="admin-card-heading"><div><span className="eyebrow">STOREFRONT CATALOG</span><h2>Products <small>({products.length})</small></h2></div></div>
          {loading ? <div className="admin-empty">Loading products…</div> : products.length === 0 ? <div className="admin-empty">No products yet. Add your first piece.</div> : <div className="admin-product-list">{products.map(product => <article className="admin-product-row" key={product.id}><img src={photo(product.image, 180)} alt=""/><div className="admin-product-description"><h3>{product.name}</h3><span>{product.category} · {product.color}</span></div><strong>${Number(product.price).toFixed(2)}</strong><div className="admin-row-actions"><button onClick={() => editProduct(product)} aria-label={`Edit ${product.name}`}><Pencil size={15}/></button><button onClick={() => removeProduct(product)} aria-label={`Delete ${product.name}`}><Trash2 size={15}/></button></div></article>)}</div>}
        </section>
      </div>}

      {view === 'buyers' && <section className="admin-card buyers-card"><div className="admin-card-heading"><div><span className="eyebrow">REGISTERED BUYERS</span><h2>Recent store visits <small>({buyersLoaded ? buyers.length : '…'})</small></h2><p>Only signed-in buyers are counted. No IP addresses are collected.</p></div><ArrowDown className="buyers-sort-icon" size={17}/></div>
        {loading ? <div className="admin-empty">Loading buyer visits…</div> : buyers.length === 0 ? <div className="admin-empty">No registered buyers have visited the storefront yet.</div> : <div className="buyers-table-wrap"><table className="buyers-table"><thead><tr><th>Buyer</th><th>Email</th><th>Visits</th><th>Last visited</th></tr></thead><tbody>{buyers.map(buyer => <tr key={buyer.id}><td>{buyer.name}</td><td>{buyer.email}</td><td>{buyer.visit_count}</td><td>{new Date(buyer.last_visited_at).toLocaleString()}</td></tr>)}</tbody></table></div>}
      </section>}
      {view === 'orders' && <section className="admin-card buyers-card orders-card"><div className="admin-card-heading"><div><span className="eyebrow">BUYER ORDERS</span><h2>All orders <small>({ordersLoaded ? orders.length : '…'})</small></h2><p>Orders placed by normal buyer accounts. Checkout payments are simulated.</p></div><ClipboardList className="buyers-sort-icon" size={17}/></div>
        {loading ? <div className="admin-empty">Loading orders…</div> : orders.length === 0 ? <div className="admin-empty">No buyer orders have been placed yet.</div> : <div className="buyers-table-wrap"><table className="buyers-table orders-table"><thead><tr><th>Order</th><th>Buyer account</th><th>Items</th><th>Ship to</th><th>Total</th><th>Payment</th></tr></thead><tbody>{orders.map(order => <tr key={order.id}>
          <td><strong>#{order.id}</strong><span className="order-meta">{new Date(order.created_at).toLocaleString()}</span></td>
          <td><strong>{order.buyer_name}</strong><span className="order-meta">{order.buyer_email}</span></td>
          <td><div className="order-item-list">{order.items.map((item, index) => <span key={`${order.id}-${index}`}>{item.name} × {item.quantity} · ${Number(item.unit_price).toFixed(2)}</span>)}</div></td>
          <td><strong>{order.customer_name}</strong><span className="order-meta">{order.customer_email}</span><span className="order-meta">{order.shipping_address}, {order.city} {order.postal_code}</span></td>
          <td><strong>${Number(order.total).toFixed(2)}</strong></td>
          <td><span className="order-status">Demo successful</span></td>
        </tr>)}</tbody></table></div>}
      </section>}
      <p className="admin-footnote"><ShieldNote/> Admin changes are checked by the server. Buyer visit history is recorded when a verified buyer opens the storefront.</p>
    </section>
  </main>;
}

function CheckMark() {
  return <span className="admin-checkmark"><CheckTiny/></span>;
}

function CheckTiny() {
  return <span aria-hidden="true">✓</span>;
}

function ShieldNote() {
  return <span className="admin-shield" aria-hidden="true">◆</span>;
}

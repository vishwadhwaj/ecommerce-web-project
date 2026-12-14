import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Heart, Pencil, Plus, RotateCcw, ShieldCheck, ShoppingBag, Star, X } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { photo } from '../data/products.js';
import RatingStars from './RatingStars.jsx';

export default function ProfileModal({ user, products, favorites, onToggleFavorite, onAddToCart, onProductsUpdate, onClose, onUserUpdate }) {
  const [mode, setMode] = useState('view');
  const [section, setSection] = useState('profile');
  const [draft, setDraft] = useState({ name: user.name, email: user.email });
  const favoriteProducts = products.filter(product => favorites.includes(product.id));
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [editingReviewItemId, setEditingReviewItemId] = useState(null);
  const [reviewDraft, setReviewDraft] = useState({ rating: 5, comment: '' });
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [returnBusyItemId, setReturnBusyItemId] = useState(null);
  const [returnError, setReturnError] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const editProfile = () => {
    setSection('profile');
    setDraft({ name: user.name, email: user.email });
    setError('');
    setNotice('');
    setMode('edit');
  };

  const showOrderHistory = async () => {
    setSection('orders');
    setError('');
    setNotice('');
    setOrdersError('');
    setOrdersLoading(true);
    try {
      const result = await apiRequest('/orders');
      setOrders(result.orders);
    } catch (requestError) {
      setOrdersError(requestError.message);
    } finally {
      setOrdersLoading(false);
    }
  };

  const showFavorites = () => {
    setSection('favorites');
    setError('');
    setNotice('');
    setOrdersError('');
  };

  useEffect(() => {
    if (mode !== 'view' || section !== 'orders') return undefined;
    const refreshOrderStatuses = () => {
      apiRequest('/orders').then(result => setOrders(result.orders)).catch(() => {});
    };
    const interval = window.setInterval(refreshOrderStatuses, 10000);
    return () => window.clearInterval(interval);
  }, [mode, section]);

  const addFavoriteToBag = product => {
    onAddToCart(product);
    setNotice(`${product.name} added to your bag.`);
  };

  const requestProductReturn = async (order, item) => {
    setReturnBusyItemId(item.id);
    setReturnError(null);
    setOrdersError('');
    try {
      const result = await apiRequest(`/orders/${order.id}/items/${item.id}/return-request`, { method: 'POST', body: '{}' });
      setOrders(current => current.map(currentOrder => currentOrder.id === order.id
        ? { ...currentOrder, items: currentOrder.items.map(currentItem => currentItem.id === item.id ? { ...currentItem, return_request: result.return_request } : currentItem) }
        : currentOrder));
      setNotice(`Your return request for ${item.name} was sent to the admin.`);
    } catch (requestError) {
      setReturnError({ itemId: item.id, message: requestError.message });
    } finally {
      setReturnBusyItemId(null);
    }
  };

  const editOrderItemReview = item => {
    setReviewDraft({ rating: item.review?.rating || 5, comment: item.review?.comment || '' });
    setReviewError('');
    setEditingReviewItemId(item.id);
  };

  const saveOrderItemReview = async (event, order, item) => {
    event.preventDefault();
    setReviewBusy(true);
    setReviewError('');
    setOrdersError('');
    try {
      const result = await apiRequest(`/orders/${order.id}/items/${item.id}/review`, {
        method: 'PUT',
        body: JSON.stringify(reviewDraft),
      });
      setOrders(current => current.map(currentOrder => currentOrder.id === order.id
        ? { ...currentOrder, items: currentOrder.items.map(currentItem => currentItem.id === item.id ? { ...currentItem, review: result.review } : currentItem) }
        : currentOrder));
      setEditingReviewItemId(null);
      setNotice(`Your review for ${item.name} was saved and appears on that product.`);
      try {
        onProductsUpdate(await apiRequest('/products'));
      } catch {
        // The next catalog refresh will pick up the saved rating.
      }
    } catch (requestError) {
      setReviewError(requestError.message);
    } finally {
      setReviewBusy(false);
    }
  };

  const saveProfile = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      if (result.emailChangePending) {
        setNotice(result.message);
        setMode('verify');
      } else {
        onUserUpdate(result.user);
        setDraft({ name: result.user.name, email: result.user.email });
        setNotice('Your account details have been updated.');
        setMode('view');
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const verifyEmail = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest('/auth/profile/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      onUserUpdate(result.user);
      setDraft({ name: result.user.name, email: result.user.email });
      setCode('');
      setNotice('Your account details have been updated.');
      setMode('view');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest('/auth/profile/resend-code', { method: 'POST', body: '{}' });
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return <div className="profile-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-title">
      <header className="profile-heading">
        <div><span className="eyebrow">MORROW ACCOUNT</span><h2 id="profile-title">{mode === 'verify' ? 'Verify your email' : mode === 'view' && section === 'orders' ? 'My order history' : mode === 'view' && section === 'favorites' ? 'My favorites' : 'Your profile'}</h2></div>
        <button className="icon-btn" onClick={onClose} aria-label="Close profile"><X size={20}/></button>
      </header>

      {error && <p className="profile-message error" role="alert">{error}</p>}
      {notice && <p className="profile-message success" role="status">{notice}</p>}

      {mode === 'view' && <nav className="profile-tabs" aria-label="Account sections">
        <button className={section === 'profile' ? 'active' : ''} onClick={() => {setSection('profile');setError('');setOrdersError('')}}>Account details</button>
        <button className={section === 'orders' ? 'active' : ''} onClick={showOrderHistory}>My order history</button>
        <button className={section === 'favorites' ? 'active' : ''} onClick={showFavorites}>Favorites <span>{favoriteProducts.length}</span></button>
      </nav>}

      {mode === 'view' && section === 'profile' && <>
        <dl className="profile-details">
          <div><dt>Full name</dt><dd>{user.name}</dd></div>
          <div><dt>Email address</dt><dd>{user.email}</dd></div>
          <div><dt>Account type</dt><dd>Buyer</dd></div>
        </dl>
        <p className="profile-security"><ShieldCheck size={15}/> A new email address must be verified before it replaces your sign-in email.</p>
        <button className="profile-primary" onClick={editProfile}><Pencil size={15}/> Edit profile</button>
      </>}

      {mode === 'view' && section === 'orders' && <section className="profile-orders" aria-label="My order history">
        {ordersError && <p className="profile-message error" role="alert">{ordersError}</p>}
        {ordersLoading ? <p className="profile-orders-empty">Loading your orders…</p> : ordersError ? null : orders.length === 0 ? <div className="profile-orders-empty"><ShoppingBag size={22}/><h3>No orders yet</h3><p>Completed purchases will appear here.</p><button className="profile-secondary" onClick={onClose}>Continue shopping</button></div> : <div className="profile-order-list">{orders.map(order => <article className="profile-order-card" key={order.id}>
          <header><div><strong>Order #{order.id}</strong><span>{new Date(order.created_at).toLocaleString()}</span></div><span className="profile-order-status">Demo successful</span></header>
          <div className="profile-order-items">{order.items.map(item => <div className="profile-order-item" key={item.id}>
            <div className="profile-order-item-heading"><span>{item.name} × {item.quantity}</span><span>${Number(item.unit_price * item.quantity).toFixed(2)}</span></div>
            {editingReviewItemId === item.id ? <form className="order-review-form" onSubmit={event => saveOrderItemReview(event, order, item)}>
              <div className="order-review-form-heading"><span>{item.review ? `Update review for ${item.name}` : `Rate and review ${item.name}`}</span><span>{reviewDraft.rating} / 5</span></div>
              <div className="order-review-picker" role="radiogroup" aria-label={`Rating for ${item.name}, out of 5`}>
                {[1, 2, 3, 4, 5].map(rating => <button key={rating} type="button" role="radio" aria-checked={reviewDraft.rating === rating} aria-label={`${rating} ${rating === 1 ? 'star' : 'stars'}`} onClick={() => setReviewDraft(current => ({ ...current, rating }))}><Star size={19} fill={reviewDraft.rating >= rating ? 'currentColor' : 'none'}/></button>)}
              </div>
              <label>Comment<textarea value={reviewDraft.comment} onChange={event => setReviewDraft(current => ({ ...current, comment: event.target.value }))} required maxLength="1000" placeholder={`What did you think of the ${item.name}?`}/></label>
              <div className="order-review-form-footer"><span>{reviewDraft.comment.length}/1000</span><div><button className="profile-review-cancel" type="button" onClick={() => {setEditingReviewItemId(null);setReviewError('')}}>Cancel</button><button className="profile-review-save" type="submit" disabled={reviewBusy || !reviewDraft.comment.trim()}>{reviewBusy ? 'Saving…' : 'Save review'} <Check size={13}/></button></div></div>
              {reviewError && <p className="profile-message error" role="alert">{reviewError}</p>}
            </form> : item.review ? <div className="order-review-display">
              <div className="order-review-display-heading"><strong>Your review</strong><RatingStars rating={item.review.rating} size={12}/><span>{item.review.rating}/5</span></div>
              <p>“{item.review.comment}”</p>
              <button className="profile-review-edit" type="button" onClick={() => editOrderItemReview(item)}>Edit review for {item.name}</button>
            </div> : <button className="profile-review-start" type="button" onClick={() => editOrderItemReview(item)}>Rate and comment on {item.name}</button>}
            <div className="order-item-return" id={`order-item-return-${item.id}`}>
              {item.return_request?.status === 'confirmed' ? <div className="order-return-status confirmed"><RotateCcw size={12}/><span>Return confirmed{item.return_request.confirmed_at ? ` · ${new Date(item.return_request.confirmed_at).toLocaleDateString()}` : ''}</span></div>
                : item.return_request?.status === 'requested' ? <div className="order-return-status requested"><RotateCcw size={12}/><span>Return requested · awaiting admin approval</span></div>
                  : <>
                    {item.return_request?.status === 'cancelled' && <div className="order-return-status cancelled"><RotateCcw size={12}/><span>Return request cancelled{item.return_request.cancelled_at ? ` · ${new Date(item.return_request.cancelled_at).toLocaleDateString()}` : ''}</span></div>}
                    <a className="order-return-link" href={`#order-item-return-${item.id}`} aria-disabled={returnBusyItemId === item.id} onClick={event => {event.preventDefault();if (returnBusyItemId !== item.id) requestProductReturn(order, item)}}><RotateCcw size={12}/>{returnBusyItemId === item.id ? 'Sending return request…' : item.return_request?.status === 'cancelled' ? 'Request return again' : `Return ${item.name}`} <ArrowRight size={12}/></a>
                  </>}
              {returnError?.itemId === item.id && <p className="profile-message error" role="alert">{returnError.message}</p>}
            </div>
          </div>)}</div>
          <footer><span>Delivering to {order.customer_name}, {order.city}</span><strong>Total ${Number(order.total).toFixed(2)}</strong></footer>
        </article>)}</div>}
      </section>}

      {mode === 'view' && section === 'favorites' && <section className="profile-favorites" aria-label="My favorite products">
        {favoriteProducts.length === 0 ? <div className="profile-orders-empty"><Heart size={22}/><h3>No favorites yet</h3><p>Tap the heart on a product to save it here.</p><button className="profile-secondary" onClick={onClose}>Browse products</button></div> : <div className="profile-favorite-list">{favoriteProducts.map(product => <article className="profile-favorite-card" key={product.id}>
          <img src={photo(product.image, 180)} alt={product.name}/>
          <div className="profile-favorite-info"><h3>{product.name}</h3><span>{product.color} · {product.category}</span><strong>${Number(product.price).toFixed(2)}</strong></div>
          <div className="profile-favorite-actions"><button className="profile-favorite-remove" onClick={() => onToggleFavorite(product.id)} aria-label={`Remove ${product.name} from favorites`}><Heart size={14} fill="currentColor"/> Remove</button><button className="profile-favorite-add" onClick={() => addFavoriteToBag(product)} aria-label={`Add ${product.name} to bag`}>Add to bag <Plus size={13}/></button></div>
        </article>)}</div>}
      </section>}

      {mode === 'edit' && <form className="profile-form" onSubmit={saveProfile}>
        <label>Full name<input autoComplete="name" value={draft.name} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} required minLength="2" maxLength="100"/></label>
        <label>Email address<input type="email" autoComplete="email" value={draft.email} onChange={event => setDraft(current => ({ ...current, email: event.target.value }))} required/></label>
        <p className="profile-hint">Changing your email requires a one-time verification code sent to the new address.</p>
        <div className="profile-actions">
          <button className="profile-secondary" type="button" onClick={() => {setMode('view');setError('');setNotice('')}}>Cancel</button>
          <button className="profile-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'} <ArrowRight size={15}/></button>
        </div>
      </form>}

      {mode === 'verify' && <form className="profile-form" onSubmit={verifyEmail}>
        <p className="profile-intro">Enter the six-digit code sent to <strong>{draft.email}</strong> to confirm your new sign-in email.</p>
        <label>Verification code<input value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" required pattern="[0-9]{6}" maxLength="6" autoFocus/></label>
        <button className="profile-primary" type="submit" disabled={busy || code.length !== 6}>{busy ? 'Verifying…' : 'Verify and save'} <Check size={15}/></button>
        <button className="profile-resend" type="button" onClick={resendCode} disabled={busy}>Send a new code</button>
        <button className="profile-back" type="button" onClick={() => {setMode('edit');setError('');setNotice('')}}><ArrowLeft size={14}/> Back to profile details</button>
      </form>}
    </section>
  </div>;
}

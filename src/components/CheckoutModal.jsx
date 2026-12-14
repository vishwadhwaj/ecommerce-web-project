import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';

export default function CheckoutModal({ total, onClose, onComplete }) {
  const [step, setStep] = useState('details');
  const [customer, setCustomer] = useState(null);
  const [orderTotal, setOrderTotal] = useState(total);
  const [paymentError, setPaymentError] = useState('');
  const [paying, setPaying] = useState(false);

  const continueToPayment = event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setCustomer({
      name: fields.get('name'),
      email: fields.get('email'),
      address: fields.get('address'),
      city: fields.get('city'),
      postalCode: fields.get('postalCode'),
    });
    setStep('payment');
  };

  const completeDemoPayment = async event => {
    event.preventDefault();
    setPaymentError('');
    setPaying(true);
    try {
      const order = await onComplete(customer);
      if (order?.total != null) setOrderTotal(order.total);
      setStep('success');
    } catch (error) {
      setPaymentError(error.message || 'Could not save your order. Please try again.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="checkout-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="checkout-modal" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
        <header className="checkout-header">
          <div>
            <span className="eyebrow">MORROW CHECKOUT</span>
            <h2 id="checkout-title">
              {step === 'details' && 'Your details'}
              {step === 'payment' && 'Payment'}
              {step === 'success' && 'You’re all set'}
            </h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close checkout"><X size={20}/></button>
        </header>

        {step !== 'success' && <div className="checkout-steps" aria-label={`Step ${step === 'details' ? '1' : '2'} of 2`}>
          <span className={step === 'details' ? 'current' : 'complete'}><b>{step === 'payment' ? <Check size={13}/> : '1'}</b> Details</span>
          <i />
          <span className={step === 'payment' ? 'current' : ''}><b>2</b> Payment</span>
        </div>}

        {step === 'details' && <form className="checkout-form" onSubmit={continueToPayment}>
          <p className="checkout-intro">Where should we send your thoughtful things?</p>
          <label>Full name<input name="name" autoComplete="name" placeholder="Alex Morgan" required autoFocus /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" placeholder="alex@example.com" required /></label>
          <label>Street address<input name="address" autoComplete="street-address" placeholder="123 Market Street" required /></label>
          <div className="checkout-row">
            <label>City<input name="city" autoComplete="address-level2" placeholder="Brooklyn" required /></label>
            <label>Postal code<input name="postalCode" autoComplete="postal-code" placeholder="11201" required /></label>
          </div>
          <button className="checkout-submit" type="submit">Continue to payment <ArrowRight size={16}/></button>
          <p className="demo-note">Demo checkout only. Your details stay in this browser session.</p>
        </form>}

        {step === 'payment' && <form className="checkout-form" onSubmit={completeDemoPayment}>
          <div className="customer-summary">
            <div><strong>{customer?.name}</strong><span>{customer?.email}</span></div>
            <span>{customer?.address}, {customer?.city} {customer?.postalCode}</span>
          </div>
          <p className="checkout-intro">Enter any sample card details to complete this demo.</p>
          {paymentError && <p className="checkout-error" role="alert">{paymentError}</p>}
          <label>Name on card<input autoComplete="off" placeholder={customer?.name || 'Alex Morgan'} /></label>
          <label>Card number<input inputMode="numeric" autoComplete="off" placeholder="4242 4242 4242 4242" /></label>
          <div className="checkout-row">
            <label>Expiry date<input inputMode="numeric" autoComplete="off" placeholder="MM / YY" /></label>
            <label>Security code<input inputMode="numeric" autoComplete="off" placeholder="CVC" /></label>
          </div>
          <button className="checkout-submit" type="submit" disabled={paying}>{paying ? 'Saving order…' : <>Pay ${orderTotal} <ArrowRight size={16}/></>}</button>
          <p className="demo-note">This is a dummy payment. No charge will be made.</p>
          <button className="checkout-back" type="button" onClick={() => setStep('details')}><ArrowLeft size={14}/> Back to details</button>
        </form>}

        {step === 'success' && <div className="checkout-success">
          <div className="success-icon"><Check size={25}/></div>
          <p className="eyebrow">DEMO PAYMENT APPROVED</p>
          <h3>Thank you, {customer?.name?.split(' ')[0]}.</h3>
          <p>Your demo order is confirmed. No payment has been processed. Contact email: {customer?.email}.</p>
          <div className="success-total"><span>Order total</span><strong>${orderTotal}</strong></div>
          <button className="checkout-submit" onClick={onClose}>Continue shopping <ArrowRight size={16}/></button>
        </div>}
      </section>
    </div>
  );
}

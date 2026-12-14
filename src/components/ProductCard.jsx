import React, { useState } from 'react';
import { ChevronDown, Heart, MessageCircle, Plus } from 'lucide-react';
import { photo } from '../data/products.js';
import { apiRequest } from '../lib/api.js';
import RatingStars from './RatingStars.jsx';

export default function ProductCard({ product, index, isFavorite, onToggleFavorite, onAddToCart }) {
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [reviewDetails, setReviewDetails] = useState(null);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState('');

  const toggleReviews = async () => {
    if (reviewsOpen) {
      setReviewsOpen(false);
      return;
    }
    setReviewsOpen(true);
    if (!product.review_count) return;
    setReviewsLoading(true);
    setReviewsError('');
    try {
      setReviewDetails(await apiRequest(`/products/${product.id}/reviews`));
    } catch (error) {
      setReviewsError(error.message);
    } finally {
      setReviewsLoading(false);
    }
  };

  return (
    <article className="product-card" style={{ '--delay': `${index * 70}ms` }}>
      <div className="product-image-wrap">
        <img src={photo(product.image)} alt={product.name} loading="lazy" />
        {product.tag && <span className="product-tag">{product.tag}</span>}
        <button
          className={`favorite ${isFavorite ? 'favorited' : ''}`}
          aria-label={`${isFavorite ? 'Remove' : 'Add'} ${product.name} ${isFavorite ? 'from' : 'to'} favorites`}
          aria-pressed={isFavorite}
          onClick={() => onToggleFavorite(product.id)}
        >
          <Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
        <button className="quick-add" onClick={() => onAddToCart(product)}>
          Quick add <Plus size={15} />
        </button>
      </div>
      <div className="product-info">
        <div>
          <h3>{product.name}</h3>
          <span>{product.color} · {product.category}</span>
        </div>
        <strong>${product.price}</strong>
      </div>
      <div className="product-review-disclosure">
        <button className="product-reviews-toggle" type="button" onClick={toggleReviews} disabled={!product.review_count} aria-expanded={reviewsOpen} aria-controls={`product-reviews-${product.id}`}>
          <span><MessageCircle size={13}/>{product.review_count ? `${reviewsOpen ? 'Hide' : 'Show'} ratings & comments (${product.review_count})` : 'No reviews yet'}</span>
          {product.review_count > 0 && <ChevronDown className={reviewsOpen ? 'open' : ''} size={14}/>}
        </button>
        {reviewsOpen && <div className="product-reviews-panel" id={`product-reviews-${product.id}`}>
          {reviewsLoading ? <p className="product-reviews-state">Loading reviews…</p> : reviewsError ? <p className="product-reviews-state error" role="alert">{reviewsError}</p> : !reviewDetails?.reviews?.length ? <p className="product-reviews-state">No reviews yet.</p> : <>
            <div className="product-review-average"><RatingStars rating={reviewDetails.rating_average} size={11}/><span>{Number(reviewDetails.rating_average).toFixed(1)} / 5 · {reviewDetails.review_count} {reviewDetails.review_count === 1 ? 'review' : 'reviews'}</span></div>
            {reviewDetails.reviews.map((review, reviewIndex) => <blockquote className="product-review-quote" key={`${product.id}-review-${reviewIndex}`}>
              <RatingStars rating={review.rating} size={10}/><p>“{review.comment}”</p>
            </blockquote>)}
          </>}
        </div>}
      </div>
    </article>
  );
}

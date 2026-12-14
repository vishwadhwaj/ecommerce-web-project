import React from 'react';
import { Heart, Plus } from 'lucide-react';
import { photo } from '../data/products.js';
import RatingStars from './RatingStars.jsx';

export default function ProductCard({ product, index, isFavorite, onToggleFavorite, onAddToCart }) {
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
      {product.review_count > 0 && <div className="product-review-summary">
        <div className="product-review-average"><RatingStars rating={product.rating_average} size={11}/><span>{Number(product.rating_average).toFixed(1)} / 5 · {product.review_count}</span></div>
        {(product.reviews || []).map((review, reviewIndex) => <blockquote className="product-review-quote" key={`${product.id}-review-${reviewIndex}`}>
          <RatingStars rating={review.rating} size={10}/><p>“{review.comment}”</p>
        </blockquote>)}
      </div>}
    </article>
  );
}

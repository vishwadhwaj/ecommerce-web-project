import React from 'react';
import { Heart, Plus } from 'lucide-react';
import { photo } from '../data/products.js';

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
    </article>
  );
}

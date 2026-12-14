import React from 'react';
import { Star } from 'lucide-react';

export default function RatingStars({ rating = 0, size = 13 }) {
  const value = Number(rating) || 0;
  return <span className="rating-stars" role="img" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map(star => <Star key={star} size={size} fill={star <= value ? 'currentColor' : 'none'} aria-hidden="true"/>)}
  </span>;
}

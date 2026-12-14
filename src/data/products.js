export const products = [
  { id: 1, name: 'Everyday Ceramic Mug', category: 'Home', price: 28, color: 'Oat', image: 'photo-1514228742587-6b1558fcca3d', tag: 'Bestseller' },
  { id: 2, name: 'Linen Market Tote', category: 'Accessories', price: 42, color: 'Natural', image: 'photo-1590874103328-eac38a683ce7', tag: 'New' },
  { id: 3, name: 'Ribbed Glass Carafe', category: 'Home', price: 36, color: 'Clear', image: 'photo-1793078479671-0ac8c7a6ff70' },
  { id: 4, name: 'Soft Form Throw', category: 'Textiles', price: 88, color: 'Sage', image: 'photo-1600210492486-724fe5c67fb0', tag: 'Low stock' },
  { id: 5, name: 'Sunday Stoneware Bowl', category: 'Home', price: 34, color: 'Chalk', image: 'photo-1610701596007-11502861dcfa' },
  { id: 6, name: 'Gathered Cotton Apron', category: 'Textiles', price: 58, color: 'Clay', image: 'photo-1600210492486-724fe5c67fb0' },
];

export const categories = ['All pieces', 'Home', 'Textiles', 'Accessories'];

export const photo = (id, width = 700) => {
  if (String(id).startsWith('http')) return id;
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
};

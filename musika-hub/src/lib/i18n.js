// Minimal i18n. English is complete; Shona (sn) and Ndebele (nd) are STARTER entries only —
// have a native speaker review and complete them. Missing keys fall back to English.
export const LANGS = { en: 'English', sn: 'Shona', nd: 'Ndebele' }

const en = {
  home: 'Home', status: 'Status', map: 'Map', post: 'Post', orders: 'Orders', messages: 'Messages',
  search: 'Search products, shops…', searchBtn: 'Search', chatNow: 'Chat Now', addToCart: 'Add to Cart', orderNow: 'Order Now',
  topDeals: 'Top Deals Near You', wholesaleDeals: 'Wholesale Deals', retailDeals: 'Retail Deals', newShops: 'New Shops in Your City',
  signIn: 'Sign in', signUp: 'Sign up', signOut: 'Sign out',
}
const sn = { home: 'Musha', search: 'Tsvaga…', searchBtn: 'Tsvaga' }
const nd = { home: 'Ikhaya', search: 'Sesha…', searchBtn: 'Sesha' }

const dict = { en, sn: { ...en, ...sn }, nd: { ...en, ...nd } }
export const translate = (lang, key) => (dict[lang] || en)[key] || en[key] || key

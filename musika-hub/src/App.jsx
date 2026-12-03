import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import { useAuth } from './context/AuthContext.jsx'
import Home from './pages/Home.jsx'
import { Category, SearchPage } from './pages/Browse.jsx'
import Product from './pages/Product.jsx'
import Shop from './pages/Shop.jsx'
import { Cart, Checkout } from './pages/CartCheckout.jsx'
import { Orders } from './pages/Orders.jsx'
import { Messages, Chat } from './pages/Chat.jsx'
import Alerts from './pages/Alerts.jsx'
import Auth from './pages/Auth.jsx'
import Profile from './pages/Profile.jsx'
import Post from './pages/Post.jsx'
import Packages from './pages/Packages.jsx'
import MapPage from './pages/MapPage.jsx'
import StatusPage from './pages/StatusPage.jsx'
import Admin from './pages/Admin.jsx'
import { Saved, Quote, Stats } from './pages/Misc.jsx'

function Private({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="spin">Loading…</div>
  return user ? children : <Navigate to="/auth" replace />
}

export default function App() {
  const P = (el) => <Private>{el}</Private>
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/cat/:name" element={<Category />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/product/:id" element={<Product />} />
        <Route path="/shop/:id/:tab?" element={<Shop />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={P(<Checkout />)} />
        <Route path="/orders/:tab?" element={P(<Orders />)} />
        <Route path="/messages" element={P(<Messages />)} />
        <Route path="/chat/:shopId" element={P(<Chat />)} />
        <Route path="/quote/:shopId" element={P(<Quote />)} />
        <Route path="/alerts" element={P(<Alerts />)} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/profile" element={P(<Profile />)} />
        <Route path="/saved" element={P(<Saved />)} />
        <Route path="/post/:tab?" element={P(<Post />)} />
        <Route path="/stats" element={P(<Stats />)} />
        <Route path="/packages" element={<Packages />} />
        <Route path="/map/:shopId?" element={<MapPage />} />
        <Route path="/status" element={<StatusPage />} />
        <Route path="/admin" element={P(<Admin />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

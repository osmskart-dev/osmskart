import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { ToastContainer } from './components/ToastContainer';
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { AccountPage } from './pages/AccountPage';
import { AdminDashboard } from './pages/AdminDashboard';
import {
  AboutPage,
  ContactPage,
  FaqPage,
  NotFoundPage,
  PolicyPage,
} from './pages/StaticPages';

function AppRouter() {
  const { path } = useStore();

  // Separate full-screen layout for Admin Dashboard
  if (path === '/admin' || path.startsWith('/admin/')) {
    return (
      <>
        <AdminDashboard />
        <ToastContainer />
      </>
    );
  }

  let content = <NotFoundPage />;
  if (path === '/' || path === '') {
    content = <HomePage />;
  } else if (path === '/shop') {
    content = <ShopPage />;
  } else if (path === '/categories') {
    content = <CategoriesPage />;
  } else if (path.startsWith('/product/')) {
    const slug = decodeURIComponent(path.replace('/product/', '').split('/')[0]);
    content = <ProductDetailPage slug={slug} />;
  } else if (path === '/checkout' || path === '/cart') {
    content = <CheckoutPage />;
  } else if (path === '/track') {
    content = <OrderTrackingPage />;
  } else if (path === '/account') {
    content = <AccountPage />;
  } else if (path === '/about') {
    content = <AboutPage />;
  } else if (path === '/contact') {
    content = <ContactPage />;
  } else if (path === '/faq') {
    content = <FaqPage />;
  } else if (path.startsWith('/policies/')) {
    const policyType = path.replace('/policies/', '').split('/')[0];
    content = <PolicyPage type={policyType} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <Navbar />
      <div className="flex-1">{content}</div>
      <Footer />
      <CartDrawer />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppRouter />
    </StoreProvider>
  );
}

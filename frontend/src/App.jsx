import { useEffect, useRef } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";
import { InboxProvider } from "./lib/inbox";
import { UiProvider } from "./lib/ui";
import Navbar, { Tabs } from "./components/Navbar";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import Browse from "./pages/Browse";
import ItemDetail from "./pages/ItemDetail";
import PostItem from "./pages/PostItem";
import Matches from "./pages/Matches";
import MyItems from "./pages/MyItems";
import Alerts from "./pages/Alerts";
import Admin from "./pages/Admin";
import { ForgotPassword, Login, Register, ResetPassword, VerifyEmail } from "./pages/Auth";

function Private({ children, admin = false }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return null;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (admin && !user.is_admin) return <Navigate to="/" replace />;
  return children;
}

// A new item gets a fresh page rather than the last one's state.
const Item = () => <ItemDetail key={useParams().id} />;
const Post = () => { const l = useLocation(); return <PostItem key={l.pathname + l.search} />; };

const AUTH = ["/login", "/register", "/verify-email", "/forgot-password", "/reset-password"];

function Pages() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const main = useRef(), arrived = useRef(false);
  const view = pathname.split("/")[1];

  // On a new page: start at the top and hand focus to its heading.
  useEffect(() => {
    if (!arrived.current) { arrived.current = true; return; }
    scrollTo({ top: 0, behavior: "instant" });
    if (!main.current.contains(document.activeElement)) (main.current.querySelector("h1") || main.current).focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className={user ? "app" : ""}>
      <a className="skip" href="#main">Skip to content</a>
      <Navbar />
      <main id="main" ref={main} tabIndex={-1} className={`v-${view || "home"}`}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/browse" element={<Browse />} />
          <Route path="/items/:id" element={<Item />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/post" element={<Private><Post /></Private>} />
          <Route path="/items/:id/edit" element={<Private><Post /></Private>} />
          <Route path="/my" element={<Private><MyItems /></Private>} />
          <Route path="/matches/:id?" element={<Private><Matches /></Private>} />
          <Route path="/notifications" element={<Private><Alerts /></Private>} />
          <Route path="/admin" element={<Private admin><Admin /></Private>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {view !== "matches" && !AUTH.includes(pathname) && <Footer />}
      <Tabs />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <UiProvider>
        <InboxProvider>
          <BrowserRouter><Pages /></BrowserRouter>
        </InboxProvider>
      </UiProvider>
    </AuthProvider>
  );
}

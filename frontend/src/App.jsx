import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import Effects from "./components/Effects";
import Home from "./pages/Home";
import Browse from "./pages/Browse";
import ItemDetail from "./pages/ItemDetail";
import PostItem from "./pages/PostItem";
import MatchThread from "./pages/MatchThread";
import Admin from "./pages/Admin";
import { ForgotPassword, Login, Register, ResetPassword, VerifyEmail } from "./pages/Auth";
import { MyItems, MyMatches, Notifications } from "./pages/Mine";

function Private({ children, admin = false }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <p className="text-slate-500">Loading…</p>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (admin && !user.is_admin) return <Navigate to="/" replace />;
  return children;
}

function Page({ children }) {
  const loc = useLocation();
  return <main key={loc.pathname} className="page page-enter max-w-6xl mx-auto px-4 py-8">{children}</main>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <Effects />
        <Page>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/items/:id" element={<ItemDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/post" element={<Private><PostItem /></Private>} />
            <Route path="/items/:id/edit" element={<Private><PostItem /></Private>} />
            <Route path="/my" element={<Private><MyItems /></Private>} />
            <Route path="/matches" element={<Private><MyMatches /></Private>} />
            <Route path="/matches/:id" element={<Private><MatchThread /></Private>} />
            <Route path="/notifications" element={<Private><Notifications /></Private>} />
            <Route path="/admin" element={<Private admin><Admin /></Private>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Page>
        <Footer />
      </BrowserRouter>
    </AuthProvider>
  );
}

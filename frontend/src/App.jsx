import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import Browse from "./pages/Browse";
import ItemDetail from "./pages/ItemDetail";
import PostItem from "./pages/PostItem";
import MatchThread from "./pages/MatchThread";
import Admin from "./pages/Admin";
import { Login, Register } from "./pages/Auth";
import { MyItems, MyMatches, Notifications } from "./pages/Mine";

function Private({ children, admin = false }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <p className="text-slate-500">Loading…</p>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (admin && !user.is_admin) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <main className="max-w-6xl mx-auto px-4 py-6">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/items/:id" element={<ItemDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/post" element={<Private><PostItem /></Private>} />
            <Route path="/items/:id/edit" element={<Private><PostItem /></Private>} />
            <Route path="/my" element={<Private><MyItems /></Private>} />
            <Route path="/matches" element={<Private><MyMatches /></Private>} />
            <Route path="/matches/:id" element={<Private><MatchThread /></Private>} />
            <Route path="/notifications" element={<Private><Notifications /></Private>} />
            <Route path="/admin" element={<Private admin><Admin /></Private>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <footer className="text-center text-xs text-slate-400 py-8">FindIt · Lost & Found with CLIP image matching</footer>
      </BrowserRouter>
    </AuthProvider>
  );
}

import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext'; // MAKE SURE THIS PATH IS CORRECT
import Login from './pages/Login';
import Register from './pages/Register';
import Swipe from './pages/Swipe';
import Matches from './pages/Matches';
import LandingPage from './pages/LandingPage';
import Navbar from './components/Navbar'; // NAVBAR
import ProtectedRoute from './components/ProtectedRoute';
import Chat from './pages/Chat';
import Profile from './pages/Profile'; // ADD THIS
import './App.css';

// Component to show Navbar only on protected pages
function Layout({ children }) {
  const location = useLocation();
  const protectedPaths = ['/swipe', '/matches', '/profile', '/chat']; // ADD /chat HERE
  const showNavbar = protectedPaths.some(path => location.pathname.startsWith(path));

  return (
    <>
      {showNavbar && <Navbar />}
      {children}
    </>
  );
}

function AppRoutes() {
  const { user, loading } = useAuth(); // GET USER FROM CONTEXT

  if (loading) return <div style={{textAlign: 'center', marginTop: '200px'}}>Loading Cuzzo...</div>;

  return (
    <Layout>
      <Routes>
        {/* PUBLIC ROUTES */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={user ? <Navigate to="/swipe" /> : <Login />} />
        <Route path="/register" element={user ? <Navigate to="/swipe" /> : <Register />} />

        {/* PROTECTED ROUTES */}
        <Route 
          path="/swipe" 
          element={
            <ProtectedRoute>
              <Swipe />
            </ProtectedRoute>
          } 
        />

        <Route 
          path="/matches" 
          element={
            <ProtectedRoute>
              <Matches />
            </ProtectedRoute>
          } 
        />

        {/* FIXED THIS ONE - NO MORE COMING SOON */}
        <Route 
          path="/profile" 
          element={
            <ProtectedRoute>
              <Profile user={user} setUser={() => {}} />
            </ProtectedRoute>
          } 
        />

        <Route 
          path="/chat/:id" // THIS IS CORRECT - MUST BE :id
          element={
            <ProtectedRoute>
              <Chat />
            </ProtectedRoute>
          } 
        />

        {/* CATCH ALL - redirect to home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

function App() {
  return (
    <Router>
      <AuthProvider> {/* WRAP EVERYTHING HERE */}
        <AppRoutes />
      </AuthProvider>
    </Router>
  );
}

export default App;
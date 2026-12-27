import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, isLoggingOut } = useAuth();
  const { pathname } = useLocation();

  if (isLoggingOut) {
    return null;
  }

  if (!isAuthenticated) {
    const direct = pathname.match(/^\/(chat|profile)\/([a-f\d]{24})$/i);
    if (direct) return <Navigate to={`/login?next=${direct[1]}&userId=${direct[2]}`} replace />;
    const destinations = { '/chats': 'chats', '/matches': 'matches', '/discover': 'discover', '/settings/notifications': 'notifications' };
    if (destinations[pathname]) return <Navigate to={`/login?next=${destinations[pathname]}`} replace />;
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;
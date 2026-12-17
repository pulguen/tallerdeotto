import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../../context/useAuth';
import Header from '../Header/Header';

export default function ProtectedLayout({ permission }) {
  const { user, loading, access } = useAuth();

  if (loading) return <div className="p-4 text-center text-light" role="status">Cargando...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!access[permission]) return <Navigate to={access.home} replace />;

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 p-4"><Outlet /></main>
    </div>
  );
}

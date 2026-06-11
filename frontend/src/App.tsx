import { Outlet } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import ForcePasswordChange from './components/ForcePasswordChange';

export default function App() {
  const { isAuthenticated, user, isLoading } = useAuth();
  const mustChange = !isLoading && isAuthenticated && !!user?.mustChangePassword;

  return (
    <>
      <Outlet />
      {mustChange && <ForcePasswordChange />}
    </>
  );
}

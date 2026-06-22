import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import CommandPalette from './CommandPalette';

const AdminLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const active = location.pathname.replace('/', '') || 'dashboard';
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--neutral-50)' }}>
      <Sidebar active={active} onNavigate={(id) => navigate(`/${id}`)} collapsed={!sidebarOpen} onToggle={() => setSidebarOpen(s => !s)} />
      <main style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </main>
      <CommandPalette />
    </div>
  );
};

export default AdminLayout;

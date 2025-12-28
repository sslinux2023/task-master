// src/App.tsx
import React, { useState } from 'react';
import { AuthProvider, useAuth } from './AuthContext';
import { SocketProvider } from './SocketContext';
import AuthForms from './AuthForms';
import ProtectedApp from './ProtectedApp';
import './App.css';

const AppContent: React.FC = () => {
  const { user, isLoading } = useAuth();
  const [isLogin, setIsLogin] = useState(true);

  if (isLoading) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
      }}>
        <div style={{ 
          color: 'white', 
          fontSize: '1.5rem',
          textAlign: 'center'
        }}>
          Loading...
        </div>
      </div>
    );
  }

  if (user) {
    return <ProtectedApp />;
  }

  return <AuthForms isLogin={isLogin} onSwitchMode={() => setIsLogin(!isLogin)} />;
};

const App: React.FC = () => {
  return (
    <AuthProvider>
      <SocketProvider>
        <AppContent />
      </SocketProvider>
    </AuthProvider>
  );
};

export default App;
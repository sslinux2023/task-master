// AuthForms.tsx
import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from './AuthContext';
import './AuthForms.css';

interface AuthFormsProps {
  onSwitchMode: () => void;
  isLogin: boolean;
}

const AuthForms: React.FC<AuthFormsProps> = ({ onSwitchMode, isLogin }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Basic validation
    if (!email || !password) {
      setError('Please fill in all required fields');
      setLoading(false);
      return;
    }

    if (!isLogin && !name) {
      setError('Please fill in all required fields');
      setLoading(false);
      return;
    }

    try {
      const endpoint = isLogin ? 'login' : 'register';
      const payload = isLogin ? { email, password } : { name, email, password };
      
      console.log('Sending request to:', `http://localhost:5000/api/auth/${endpoint}`);
      console.log('Payload:', payload);
      
      const response = await axios.post(`http://localhost:5000/api/auth/${endpoint}`, payload, {
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      console.log('Response received:', response.data);
      
      // Make sure we're passing the correct parameters to login
      login(response.data.token, response.data.user);
    } catch (err: any) {
      console.error('Authentication error:', err);
      
      if (err.response) {
        // Server responded with an error status
        setError(err.response.data.message || 'An error occurred during authentication');
      } else if (err.request) {
        // Request was made but no response received
        setError('Cannot connect to the server. Please try again later.');
      } else {
        // Something else happened
        setError('An unexpected error occurred');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <form className="auth-form" onSubmit={handleSubmit}>
        <h2>{isLogin ? 'Login to TaskMaster' : 'Create an Account'}</h2>
        
        {error && <div className="error-message">{error}</div>}
        
        {!isLogin && (
          <div className="form-group">
            <label htmlFor="name">Full Name</label>
            <input
              type="text"
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Enter your full name"
            />
          </div>
        )}
        
        <div className="form-group">
          <label htmlFor="email">Email Address</label>
          <input
            type="email"
            id="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="Enter your email"
          />
        </div>
        
        <div className="form-group">
          <label htmlFor="password">Password</label>
          <input
            type="password"
            id="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder="Enter your password"
            minLength={6}
          />
        </div>
        
        <button type="submit" className="auth-button" disabled={loading}>
          {loading && <span className="loading-spinner"></span>}
          {loading ? 'Processing...' : (isLogin ? 'Sign In' : 'Create Account')}
        </button>
        
        <div className="auth-switch">
          <p>
            {isLogin ? "Don't have an account? " : "Already have an account? "}
            <button type="button" onClick={onSwitchMode}>
              {isLogin ? 'Sign Up' : 'Sign In'}
            </button>
          </p>
        </div>
      </form>
    </div>
  );
};

export default AuthForms;
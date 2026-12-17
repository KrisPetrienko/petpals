import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { setAfterAuth } from './lib/pros.js';
import { currentUser, HOME_OF } from './lib/users.js';
import { rememberRef } from './lib/referrals.js';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import Dashboard from './pages/dashboard/Dashboard.jsx';
import Provider from './pages/provider/Provider.jsx';
import Groomer from './pages/groomer/Groomer.jsx';
import Trainer from './pages/trainer/Trainer.jsx';
import ReadyGate from './components/ReadyGate.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

/* Personal link of a provider (/s/<slug>): signed-in owners land on that profile in their dashboard;
   otherwise sign in (or sign up) first and come back to it (lib/pros.js afterAuth) */
function ProLink() {
  const { slug } = useParams();
  const target = '/dashboard/overview?pro=' + encodeURIComponent(slug);
  if (currentUser()?.role === 'owner') return <Navigate to={target} replace />;
  setAfterAuth(target);
  return <Navigate to="/login?from=link" replace />;
}

/* A friend's invite link (/r/<CODE>, lib/referrals.js): the code waits for the sign-up, which credits the welcome bonus */
function RefLink() {
  const { code } = useParams();
  const me = currentUser();
  if (me) return <Navigate to={me.role === 'owner' ? '/dashboard/payments' : '/'} replace />;
  rememberRef(code);
  return <Navigate to="/signup?role=owner" replace />;
}

/* Old addresses: sitters and vet clinics used to share /provider/<view> */
function OldProvider() {
  const { view } = useParams();
  const role = currentUser()?.role;
  if (!['sitter', 'vet'].includes(role)) return <Navigate to={HOME_OF[role] || '/login'} replace />;
  return <Navigate to={HOME_OF[role] + (view ? '/' + view : '')} replace />;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <ReadyGate />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/dashboard" element={<Navigate to="/dashboard/overview" replace />} />
        <Route path="/dashboard/:view" element={<Dashboard />} />
        <Route path="/sitter" element={<Navigate to="/sitter/today" replace />} />
        <Route path="/sitter/:view" element={<Provider role="sitter" />} />
        <Route path="/vet" element={<Navigate to="/vet/board" replace />} />
        <Route path="/vet/:view" element={<Provider role="vet" />} />
        <Route path="/provider" element={<OldProvider />} />
        <Route path="/provider/:view" element={<OldProvider />} />
        <Route path="/groomer" element={<Navigate to="/groomer/today" replace />} />
        <Route path="/groomer/:view" element={<Groomer />} />
        <Route path="/trainer" element={<Navigate to="/trainer/today" replace />} />
        <Route path="/trainer/:view" element={<Trainer />} />
        <Route path="/s/:slug" element={<ProLink />} />
        <Route path="/r/:code" element={<RefLink />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

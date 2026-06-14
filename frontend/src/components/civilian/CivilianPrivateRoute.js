// ============================================================
// CivilianPrivateRoute.js (v63) — guards civilian portal routes
// No civilian token → redirect to /civilian/login
// ============================================================

import React from 'react';
import { Navigate } from 'react-router-dom';
import { isCivilianLoggedIn } from '../../services/civilianAuthApi';

export default function CivilianPrivateRoute({ children }) {
  if (!isCivilianLoggedIn()) {
    return <Navigate to="/civilian/login" replace />;
  }
  return children;
}

// src/App.jsx
import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

import { useAuth } from './context/useAuth';
import ProtectedLayout from './common/Layout/ProtectedLayout/ProtectedLayout';

import Login from './features/Users/Login';
import Register from './features/Users/Register';
import Home from './features/Home/Home';
import Portafolio from './features/Portafolio/Portafolio';

import Admin from './features/Control/ControlHome/Admin';
import Ingresos from './features/Control/Ingresos/Ingresos';
import GastosHome from './features/Control/Gastos/GastosHome';
import TrabajosAdmin from './features/Control/Trabajos/TrabajosAdmin';
import MensajesAdmin from './features/Control/Mensajes/MensajesAdmin';

// Servicios Destacados
import DisenoGrafico from './features/Home/ServiciosDestacados/DiseñoGrafico/DiseñoGrafico';
import SocialMedia from './features/Home/ServiciosDestacados/SocialMedia/SocialMedia';
import DiseñoWeb from './features/Home/ServiciosDestacados/DiseñoWeb/DiseñoWeb';
import DesarrolloSoftware from './features/Home/ServiciosDestacados/DesarrolloSoftware/DesarrolloSoftware';
import Impresiones from './features/Home/ServiciosDestacados/Impresiones/Impresiones';

// Estampado (hub + subservicios)
import Estampado from './features/Home/ServiciosDestacados/Estampado/Estampado';
import Serigrafia from './features/Home/ServiciosDestacados/Estampado/Serigrafia';
import Vinilo from './features/Home/ServiciosDestacados/Estampado/Vinilo';
import DTF from './features/Home/ServiciosDestacados/Estampado/DTF';
function PublicOnlyRoute({ children }) {
  const { user, loading, access } = useAuth();

  if (loading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: '#e5edf3' }}>
        Cargando...
      </div>
    );
  }

  return user ? <Navigate to={access.home} replace /> : children;
}

export default function App() {
  return (
    <Routes>
      {/* Público */}
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <Login />
          </PublicOnlyRoute>
        }
      />
      <Route path="/register" element={<Register />} />
      <Route path="/" element={<Home />} />

      {/* Servicios públicos */}
      <Route path="/servicios/diseño-grafico" element={<DisenoGrafico />} />
      <Route path="/servicios/social-media" element={<SocialMedia />} />
      <Route path="/servicios/diseño-web" element={<DiseñoWeb />} />
      <Route path="/servicios/desarrollo-software" element={<DesarrolloSoftware />} />
      <Route path="/servicios/estampado" element={<Estampado />} />
      <Route path="/servicios/estampado/serigrafia" element={<Serigrafia />} />
      <Route path="/servicios/estampado/vinilo" element={<Vinilo />} />
      <Route path="/servicios/estampado/dtf" element={<DTF />} />
      <Route path="/servicios/impresiones-profesionales" element={<Impresiones />} />

      {/* Portafolio público */}
      <Route path="/portafolio" element={<Portafolio />} />


      <Route element={<ProtectedLayout permission="isAdmin" />}>
        <Route path="/admin" element={<Admin />} />
        <Route path="/ingresos" element={<Ingresos />} />
        <Route path="/gastos" element={<GastosHome />} />
        <Route path="/trabajos" element={<TrabajosAdmin />} />
      </Route>
      <Route element={<ProtectedLayout permission="canManageMessages" />}>
        <Route path="/mensajes" element={<MensajesAdmin />} />
      </Route>

      {/* 404 */}
      <Route
        path="*"
        element={
          <div style={{ padding: '2rem', color: '#e5edf3' }}>
            404 Not Found
          </div>
        }
      />
    </Routes>
  );
}

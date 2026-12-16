// src/features/Home/Home.jsx

import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import './Home.css';

import ServiciosDestacados from './ServiciosDestacados/ServiciosDestacados';
import TrabajosRecientes from './TrabajosRecientes/TrabajosRecientes';
import Productos from './Productos/Productos';
import HeaderHome from './Header/HeaderHome';
import BasicoStoreBanner from './BasicoStore/BasicoStoreBanner';
import InfoSection from './InfoSection/InfoSection';
import Skills from './Skills/Skills';
import ContactHome from './ContactHome/ContactHome';

const Home = () => {
  const { hash, key } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const section = document.getElementById(hash.slice(1));
    if (!section) return;

    // El menú desplegado cambia la posición de las secciones hasta terminar de cerrar.
    let cancelled = false;
    const frame = requestAnimationFrame(async () => {
      const menu = document.getElementById('responsive-navbar-nav');
      const transitions = menu?.getAnimations?.() ?? [];
      await Promise.allSettled(transitions.map(animation => animation.finished));
      if (cancelled) return;

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      section.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'start' });
      const target = hash === '#contacto' ? section.querySelector('#nombre') : section;
      target?.focus({ preventScroll: true });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [hash, key]);

  return (
    <div className="contenedor-home home-page">
      {/* Hero: full-width */}
      <section className="home-section home-section--flush" id="inicio">
        <HeaderHome />
      </section>

      {/* Servicios destacados */}
      <section className="home-section" id="servicios">
        <div className="page-container">
          <ServiciosDestacados />
        </div>
      </section>

      {/* Info Section (Nuevo separador) */}
      <InfoSection />


      {/* Ultimos Trabajos */}
      <section className="home-section" id="trabajos">
        <div className="page-container">
          <TrabajosRecientes />
        </div>
      </section>

      {/* Carrusel de productos */}
      <section className="home-section" id="productos">
        <div className="page-container">
          <Productos />
        </div>
      </section>

      {/* Banner Básico Store + título */}
      <section className="home-section" id="tienda" tabIndex={-1}>
        <div className="page-container">
          <h2 className="home-section__title">Productos destacados</h2>
          <BasicoStoreBanner />
        </div>
      </section>

      {/* Contacto */}
      <section className="home-section home-section--flush">
        <ContactHome />
      </section>

      {/* Skills / Tech Stack (Footer-like) */}
      <Skills />
    </div>
  );
};

export default Home;
